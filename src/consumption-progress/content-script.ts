import { ReadingDomTracker } from '@worldbrain/memex-common/ts/consumption-progress/reading-dom-tracker'
import {
    readingPosition,
    readingResourceKey,
} from '@worldbrain/memex-common/ts/consumption-progress/progress'
import { completionCount, timesLabel } from '@worldbrain/memex-common/ts/consumption-progress/sessions'
import { onProgressChange } from './changes'
import { createProgressButton } from './progress-button'
import { setupSavedVideoWatching } from './youtube-page'
import {
    bookmarks,
    consumptionProgress,
} from 'src/util/remote-functions-background'
import { runInBackground } from 'src/util/webextensionRPC'
import type { RemoteCollectionsInterface } from 'src/custom-lists/background/types'

/** Resume was what was asked for: go there once the place is known */
let resumeRequested = false
let applyResume: (() => void) | undefined

export function requestReadingResume() {
    resumeRequested = true
    applyResume?.()
}

async function isSavedPage(url: string) {
    const lists = runInBackground<RemoteCollectionsInterface>()
    const [bookmarked, pageLists] = await Promise.all([
        bookmarks.pageHasBookmark(url),
        lists.fetchPageLists({ url }),
    ])
    return bookmarked || pageLists.length > 0
}

/** Reading activity is personal saved-page state, not general browsing history. */
export function setupSavedPageReading(pdf?: {
    /** The PDF's own address, whatever it was opened from */
    url: string
    scrollElement: HTMLElement
    getPage: () => { pageNumber: number; pageCount: number }
}) {
    if (!pdf) {
        if (window !== window.top || !/^https?:$/.test(location.protocol))
            return
        if (/(^|\.)youtube\.com$|(^|\.)youtu\.be$/.test(location.hostname)) {
            const watching = setupSavedVideoWatching(isSavedPage)
            applyResume = () => {
                if (!resumeRequested) return
                resumeRequested = false
                watching.requestResume()
            }
            applyResume()
            return
        }
        if (document.contentType !== 'text/html') return
    }
    let tracker: ReadingDomTracker | undefined
    let resumable = false
    const resumeIfRequested = () => {
        if (!resumeRequested || !resumable) return
        resumeRequested = false
        const go = () => !stopped && tracker?.resume()
        if (document.readyState === 'complete') go()
        else window.addEventListener('load', go, { once: true })
    }
    let checking = false
    let stopped = false
    let lastCheck = 0
    let retry: ReturnType<typeof setTimeout> | undefined
    let finished = false
    const button = createProgressButton(() => {
        if (!finished) {
            tracker?.resume()
            return
        }
        void consumptionProgress
            .restartConsumptionProgress({ resourceKey: readingResourceKey(url) })
            .then(() => tracker?.startOver())
            .catch(error => console.warn('Could not start again', error))
    })
    const startedAt = location.href
    const url = pdf?.url ?? startedAt
    const resourceKey = readingResourceKey(startedAt)
    const isCurrentResource = () =>
        readingResourceKey(location.href) === resourceKey
    const isSaved = () => isSavedPage(url)
    const check = async () => {
        if (stopped || tracker || checking) return
        const remaining = 5000 - (Date.now() - lastCheck)
        if (remaining > 0) {
            if (!retry)
                retry = setTimeout(() => {
                    retry = undefined
                    void check()
                }, remaining)
            return
        }
        // Never attribute another article's scrolling to this one. Same-resource
        // fragments remain eligible.
        if (!isCurrentResource()) return
        checking = true
        lastCheck = Date.now()
        try {
            if (!(await isSaved()) || stopped || !isCurrentResource()) return
            const update = (progress) => {
                if (stopped || !isCurrentResource()) return
                finished = !!progress?.completed
                if (
                    !progress ||
                    (!progress.completed && !progress.positionRatio)
                ) {
                    button.hide()
                    return
                }
                if (progress.completed) {
                    void consumptionProgress.listConsumptionSessions().then(sessions => {
                        if (stopped || !finished) return
                        button.show(
                            `✓ Read${timesLabel(completionCount(sessions, progress))} · Read again`,
                            'Start again from the top, keeping that it was read',
                        )
                    })
                } else {
                    button.show(
                        `Resume reading · ${readingPosition(progress)}`,
                        'Return to your saved reading position',
                    )
                }
                resumable = !progress.completed
                resumeIfRequested()
            }
            tracker = new ReadingDomTracker({
                sourceUrl: url,
                document,
                scrollElement: pdf?.scrollElement,
                getPage: pdf?.getPage,
                store: {
                    getReading: (resourceKey) =>
                        consumptionProgress.getReadingConsumptionProgress({
                            resourceKey,
                        }),
                    saveReading: async (progress) => {
                        if (
                            !stopped &&
                            isCurrentResource() &&
                            (await isSaved()) &&
                            !stopped &&
                            isCurrentResource()
                        ) {
                            await consumptionProgress.setReadingConsumptionProgress(
                                progress,
                            )
                        }
                    },
                },
                onLoaded: update,
                onSaved: update,
                onError: (error) =>
                    console.warn('Reading progress unavailable', error),
            })
            const candidate = tracker
            const started = await candidate.start()
            if (!started && tracker === candidate) tracker = undefined
        } catch (error) {
            console.warn('Could not initialize saved-page reading', error)
        } finally {
            checking = false
        }
    }
    applyResume = () => {
        resumeIfRequested()
        if (resumeRequested) void check()
    }
    const stopListening = onProgressChange((keys) => {
        if (keys.includes(readingResourceKey(url))) void tracker?.refresh()
    })
    const onIntent = () => {
        // A single-page app has moved to another article: start over for it
        if (!isCurrentResource()) {
            stop()
            if (!pdf) setupSavedPageReading()
            return
        }
        void check()
    }
    document.addEventListener('wheel', onIntent, { passive: true })
    document.addEventListener('keydown', onIntent)
    document.addEventListener('touchmove', onIntent, { passive: true })
    const initial = setTimeout(() => void check(), 2000)
    const stop = () => {
        stopped = true
        stopListening()
        clearTimeout(initial)
        if (retry) clearTimeout(retry)
        retry = undefined
        document.removeEventListener('wheel', onIntent)
        document.removeEventListener('keydown', onIntent)
        document.removeEventListener('touchmove', onIntent)
        button.hide()
        void tracker?.stop()
    }
    window.addEventListener(
        'pagehide',
        () => {
            if (stopped) return
            stop()
            // A back/forward-cache restore keeps the content script alive.
            // Reattach rather than leaving this saved page permanently untracked.
            window.addEventListener(
                'pageshow',
                (event) => {
                    if (event.persisted) setupSavedPageReading(pdf)
                },
                { once: true },
            )
        },
        { once: true },
    )
}
