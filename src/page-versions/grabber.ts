import { normalizeUrl } from '@worldbrain/memex-common/ts/url-utils/normalize'

/** A page tried or copied more recently than this is left for now */
const RECENT_MS = 7 * 24 * 60 * 60 * 1000
/** Except a watched one */
const WATCHED_MS = 24 * 60 * 60 * 1000

interface SavedPage {
    url: string
    fullUrl: string
    fullTitle?: string
    text?: string
}

/** When each page was last opened here, by its URL */
export type TriedPages = { [url: string]: number }

export interface GrabCounts {
    opened: number
    /** Pages whose text has been read */
    text: number
    copies: number
    /** Left alone: now another page, or one asking to sign in */
    changed: number
    failed: number
}

/** A whole part of a path which acts, such as /logout or /reset-password */
const ACTION =
    /^(o?auth|log[-_]?out|sign[-_]?out|unsubscribe|delete|passwd|(reset|forgot)([-_]?password)?|password([-_]?reset)?)(\.[a-z]+)?$/i
/** A parameter which carries a secret, or says to act */
const PARAMETER = /^([a-z]+[-_])?(token|key)$|^(apikey|passw(or)?d)$/i

/**
 * Opening a page runs it with the user's cookies, so addresses which could do
 * something by being opened, or only mean something on one network, are left
 */
export function mayOpen(fullUrl: string): boolean {
    let url: URL
    try {
        url = new URL(fullUrl)
    } catch {
        return false
    }
    return (
        /^https?:$/.test(url.protocol) &&
        !url.port &&
        url.hostname.includes('.') &&
        !/^[\d.]+$|\.local$/.test(url.hostname) &&
        !/\.pdf$/i.test(url.pathname) &&
        !url.pathname.split('/').some((part) => ACTION.test(part)) &&
        ![...url.searchParams].some(([name, value]) =>
            [name, value, ...(PARAMETER.test(name) ? ['auth'] : [])].some(
                (part) => ACTION.test(part),
            ),
        )
    )
}

/** A dead or re-used address answers with a page of another name */
export function sameTitle(saved: string | undefined, shown: string): boolean {
    const plain = (title: string) =>
        title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
    const before = plain(saved ?? '')
    const now = plain(shown)
    // A site's name alone is part of many of its titles
    return (
        !!before &&
        (now.includes(before) ||
            (before.includes(now) && now.length >= before.length / 2))
    )
}

/**
 * Opens saved pages one at a time in a background tab, a few in each run, to
 * read the text of those which have none and to copy those which have changed
 */
export class PageGrabber {
    private opened = new Set<number>()
    private running: Promise<GrabCounts> | null = null
    private stopped = false

    constructor(
        private deps: {
            listPages: () => Promise<SavedPage[]>
            lastCopyAt: (url: string) => Promise<number | null>
            /** By URL, the pages whose changes are asked for */
            watched?: () => Promise<{
                size: number
                has(url: string): boolean
            }>
            /** Whether to read the rest of the saved pages too */
            everything?: () => Promise<boolean>
            /** Which copies the user's settings allow */
            mayCopy: () => Promise<{ first: boolean; again: boolean }>
            tried: {
                get: () => Promise<TriedPages>
                set: (tried: TriedPages) => Promise<unknown>
            }
            openTab: (url: string) => Promise<number>
            /** What the tab shows once it has loaded. Null if it never does */
            waitForLoad: (
                tabId: number,
            ) => Promise<{ url: string; title: string } | null>
            closeTab: (tabId: number) => Promise<unknown>
            saveText: (tabId: number, fullUrl: string) => Promise<unknown>
            /** True if a copy was added */
            saveCopy: (tabId: number, page: SavedPage) => Promise<boolean>
        },
    ) {}

    /** Tabs opened here, which are only to be copied once checked */
    owns(tabId: number) {
        return this.opened.has(tabId)
    }

    /** A second call while running joins the first */
    run(limit: number): Promise<GrabCounts> {
        this.running ??= this.grab(limit).finally(() => (this.running = null))
        return this.running
    }

    stop() {
        this.stopped = true
    }

    /**
     * Watched pages first, then those with no text, then those without a
     * recent copy
     */
    private async wanted(tried: TriedPages, limit: number) {
        const watched = (await this.deps.watched?.()) ?? new Set<string>()
        const everything = (await this.deps.everything?.()) ?? true
        // Reading the library is not for nothing
        if (!everything && !watched.size) {
            return []
        }
        const isRecent = (url: string, at?: number) =>
            !!at &&
            Date.now() - at < (watched.has(url) ? WATCHED_MS : RECENT_MS)
        const pages = (await this.deps.listPages()).filter(
            (page) =>
                mayOpen(page.fullUrl) &&
                (everything || watched.has(page.url)) &&
                !isRecent(page.url, tried[page.url]),
        )
        const wanted: SavedPage[] = []
        for (const page of pages) {
            if (wanted.length >= limit) {
                return wanted
            }
            if (
                watched.has(page.url) &&
                !isRecent(page.url, await this.deps.lastCopyAt(page.url))
            ) {
                wanted.push(page)
            }
        }
        const rest = pages.filter((page) => !watched.has(page.url))
        wanted.push(
            ...rest
                .filter((page) => !page.text)
                .slice(0, limit - wanted.length),
        )
        const may = await this.deps.mayCopy()
        for (const page of rest) {
            if (wanted.length >= limit) {
                break
            }
            if (!page.text) {
                continue
            }
            const at = await this.deps.lastCopyAt(page.url)
            if (at ? may.again && !isRecent(page.url, at) : may.first) {
                wanted.push(page)
            }
        }
        return wanted
    }

    private async grab(limit: number) {
        this.stopped = false
        const counts: GrabCounts = {
            opened: 0,
            text: 0,
            copies: 0,
            changed: 0,
            failed: 0,
        }
        const tried = await this.deps.tried.get()
        for (const page of await this.wanted(tried, limit)) {
            if (this.stopped) {
                break
            }
            // Fails with no window open: nothing has been tried then
            const tabId = await this.deps.openTab(page.fullUrl)
            counts.opened++
            let shouldMarkTried = false
            try {
                shouldMarkTried = await this.grabOne(tabId, page, counts)
            } catch (err) {
                counts.failed++
                console.warn('Could not read a saved page again', err)
            }
            // A failed load is normally transient (offline, blocked tab, or
            // an expired session). Do not turn it into a week-long omission.
            if (shouldMarkTried) {
                tried[page.url] = Date.now()
                await this.deps.tried.set(tried)
            }
        }
        return counts
    }

    private async grabOne(
        tabId: number,
        page: SavedPage,
        counts: GrabCounts,
    ): Promise<boolean> {
        this.opened.add(tabId)
        try {
            const shown = await this.deps.waitForLoad(tabId)
            if (!shown) {
                counts.failed++
                return false
            }
            // A page which has moved keeps its name. Without one saved, only
            // the address can tell
            const isSame = page.fullTitle
                ? sameTitle(page.fullTitle, shown.title)
                : normalizeUrl(shown.url) === page.url
            if (!isSame) {
                counts.changed++
                return true
            }
            if (!page.text) {
                await this.deps.saveText(tabId, page.fullUrl)
                counts.text++
            }
            if (await this.deps.saveCopy(tabId, page)) {
                counts.copies++
            }
            return true
        } finally {
            await this.deps.closeTab(tabId)
        }
    }
}
