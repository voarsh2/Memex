import type { ReadingConsumptionProgress } from './types'
import { readingResourceKey } from './progress'

export interface ReadingProgressStore {
    getReading(resourceKey: string): Promise<ReadingConsumptionProgress | null>
    saveReading(progress: ReadingConsumptionProgress): Promise<void>
}

/**
 * A continuation location, not a claim that the preceding text was read.
 * Only visible, deliberate scrolling followed by a dwell creates progress.
 * Restoring a location never counts as consumption.
 */
export class ReadingDomTracker {
    private previous: ReadingConsumptionProgress | null = null
    private timer?: ReturnType<typeof setTimeout>
    private active = false
    private generation = 0
    private intentAt = 0
    private pendingRatio: number | null = null
    private writes = Promise.resolve()
    private removers: Array<() => void> = []
    private visibleSince = 0
    private cleared = false
    private hadStoredProgress = false

    constructor(private options: {
        sourceUrl: string
        /** What the progress is kept under, if not the address read from */
        resourceUrl?: string
        document: Document
        scrollElement?: HTMLElement
        /** PDFs only */
        getPage?: () => { pageNumber: number; pageCount: number }
        store: ReadingProgressStore
        onLoaded?: (progress: ReadingConsumptionProgress | null) => void
        onSaved?: (progress: ReadingConsumptionProgress) => void
        onError?: (error: unknown) => void
    }) {}

    private get resourceKey() {
        const { resourceUrl, sourceUrl } = this.options
        return readingResourceKey(resourceUrl ?? sourceUrl)
    }

    private get element() {
        return this.options.scrollElement ??
            this.options.document.scrollingElement as HTMLElement | null
    }

    private get visible() {
        if (this.options.document.visibilityState === 'hidden') return false
        try {
            return this.options.document.defaultView?.parent.document.visibilityState !== 'hidden'
        } catch {
            return false
        }
    }

    /** False means initialization failed or this session was stopped while loading. */
    async start(): Promise<boolean> {
        if (this.active) return true
        this.cleared = false
        this.active = true
        const generation = ++this.generation
        try {
            this.previous = await this.options.store.getReading(
                this.resourceKey,
            )
            this.hadStoredProgress = this.previous != null
        } catch (error) {
            if (generation === this.generation) {
                this.active = false
                this.options.onError?.(error)
            }
            return false
        }
        if (!this.active || generation !== this.generation) return false
        this.options.onLoaded?.(this.previous)
        this.visibleSince = Date.now()
        const doc = this.options.document
        const target = this.options.scrollElement ?? doc
        this.listen(doc, 'wheel', this.noteIntent)
        this.listen(doc, 'touchmove', this.noteIntent)
        this.listen(doc, 'pointerdown', this.noteIntent)
        this.listen(doc, 'keydown', this.noteKeyIntent)
        this.listen(target, 'scroll', this.onScroll)
        this.listen(doc, 'visibilitychange', this.onVisibilityChange)
        // The parent can be hidden even while an iframe retains its own state.
        try {
            const parent = doc.defaultView?.parent.document
            if (parent && parent !== doc) {
                this.listen(parent, 'visibilitychange', this.onVisibilityChange)
            }
        } catch {
            // Cross-origin parent access is intentionally not required.
        }
        return true
    }

    private listen(target: EventTarget, name: string, handler: EventListener) {
        target.addEventListener(name, handler, { passive: true })
        this.removers.push(() => target.removeEventListener(name, handler))
    }

    private noteIntent = () => {
        if (this.visible) this.intentAt = Date.now()
    }

    private noteKeyIntent = (event: Event) => {
        const key = (event as KeyboardEvent).key
        if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(key)) {
            this.noteIntent()
        }
    }

    private onVisibilityChange = () => {
        this.visibleSince = Date.now()
        this.cancelPending()
        this.intentAt = 0
    }

    private cancelPending() {
        if (this.timer) clearTimeout(this.timer)
        this.timer = undefined
        this.pendingRatio = null
    }

    private onScroll = () => {
        const el = this.element
        if (!this.active || !this.visible || !el ||
            !this.intentAt || Date.now() - this.intentAt > 15000) return
        const range = el.scrollHeight - el.clientHeight
        if (range <= 0) return
        this.cancelPending()
        this.pendingRatio = Math.max(0, Math.min(1, el.scrollTop / range))
        // Do not infer reading from a page flying past while scrolling.
        this.timer = setTimeout(() => {
            this.timer = undefined
            if (!this.active || !this.visible || Date.now() - this.visibleSince < 2000) return
            const ratio = this.pendingRatio
            this.pendingRatio = null
            if (ratio == null) return
            const page = this.options.getPage?.()
            // Jumping straight to a PDF's last page is not reading it through
            const readInto =
                !page ||
                (this.previous?.pageNumber ?? 1) >= page.pageCount - 1
            const progress: ReadingConsumptionProgress = {
                // Which time through this is, so one left over cannot
                // overwrite a newer one
                ...(this.previous?.sessionId && {
                    sessionId: this.previous.sessionId,
                    sessionStartedAt: this.previous.sessionStartedAt,
                    sessionDeviceId: this.previous.sessionDeviceId,
                    restarted: this.previous.restarted,
                }),
                ...page,
                kind: 'reading',
                resourceKey: this.resourceKey,
                sourceUrl: this.options.sourceUrl,
                positionRatio: ratio,
                furthestRatio: Math.max(this.previous?.furthestRatio ?? 0, ratio),
                completed:
                    this.previous?.completed === true ||
                    (ratio >= 0.97 && readInto),
                updatedAt: Date.now(),
            }
            this.previous = progress
            const generation = this.generation
            this.writes = this.writes.then(async () => {
                if (this.cleared) return
                // A history action in another view may have removed the row.
                // Do not recreate it from this document's stale cached state.
                if (this.hadStoredProgress && !await this.options.store.getReading(progress.resourceKey)) {
                    this.forget(generation === this.generation)
                    return
                }
                await this.options.store.saveReading(progress)
                this.hadStoredProgress = true
                if (this.active && generation === this.generation) {
                    this.options.onSaved?.(progress)
                }
            }).catch(error => this.options.onError?.(error))
        }, 2000)
    }

    /** Its progress was changed elsewhere: by another tab, or by sync */
    async refresh() {
        if (!this.active) return
        const generation = this.generation
        const stored = await this.options.store.getReading(this.resourceKey)
        // A scroll waiting to be saved is newer than what was just read
        if (!this.active || generation !== this.generation || this.timer) return
        // Nor is one still being written older than what was just read
        if (stored && stored.updatedAt < (this.previous?.updatedAt ?? 0)) return
        if (!stored && this.hadStoredProgress) {
            this.forget(true)
            return
        }
        this.previous = stored
        this.hadStoredProgress = stored != null
        this.options.onLoaded?.(stored)
    }

    /** Cleared: stop, so that what is on screen does not bring it back */
    private forget(tell: boolean) {
        this.previous = null
        this.cleared = true
        this.active = false
        this.cancelPending()
        this.removers.splice(0).forEach(remove => remove())
        if (tell) this.options.onLoaded?.(null)
    }

    /** After "read again": take up the new session, from the top */
    async startOver() {
        this.cancelPending()
        this.intentAt = 0
        await this.refresh()
        if (this.element) this.element.scrollTop = 0
    }

    resume() {
        const el = this.element
        if (!el || !this.previous || this.previous.completed) return
        this.cancelPending()
        this.intentAt = 0
        el.scrollTop = Math.max(0, el.scrollHeight - el.clientHeight) *
            this.previous.positionRatio
    }

    async stop() {
        this.active = false
        this.generation++
        this.cancelPending()
        this.removers.splice(0).forEach(remove => remove())
        await this.writes
    }
}
