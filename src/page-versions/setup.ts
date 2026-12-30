import { isMemexPageAPdf } from '@worldbrain/memex-common/ts/page-indexing/utils'
import { normalizeUrl } from '@worldbrain/memex-common/ts/url-utils/normalize'
import type { PageIndexingBackground } from 'src/page-indexing/background'
import type { SupabaseAuthService } from '@worldbrain/memex-common/ts/sync-server/auth'
import { SupabasePageVersions } from 'src/sync/server/page-versions'
import { runInTab } from 'src/util/webextensionRPC'
import { keepWorkerAlive } from 'src/util/service-worker-utils'
import delay from 'src/util/delay'
import { PageVersionsBackground } from './background'
import { PageGrabber } from './grabber'
import { WatchStorage } from 'src/watching/storage'
import type { AskModel } from 'src/ai-tasks/ask-for-json'
import { worthCopying } from 'src/ai-tasks/page-change'
import { createPageVersionSettings } from './settings'
import type { PageSnapshotContentScriptInterface } from './types'
import { parseViewerAddress } from './viewer/address'

declare const chrome: any

export const GRAB_ALARM = 'page-grab'
/** A round of a few pages: all of a large library in days, a tab at a time */
const GRAB_EVERY_MINUTES = 30
const GRAB_PAGES = 10
const GRAB_TRIED = 'pageVersions.grabTried'
const PASSED_OVER = 'pageVersions.passedOver'
/** A page which has not loaded by now is given up on */
const LOAD_MS = 30 * 1000
/** Many pages fill in their content after loading */
const SETTLE_MS = 3 * 1000

async function waitForLoad(tabId: number) {
    let settle: (loaded: boolean) => void
    const loaded = new Promise<boolean>((resolve) => (settle = resolve))
    const onUpdated = (id: number, { status }: { status?: string }) => {
        if (id === tabId && status === 'complete') {
            settle(true)
        }
    }
    chrome.tabs.onUpdated.addListener(onUpdated)
    const timer = setTimeout(() => settle(false), LOAD_MS)
    try {
        if ((await chrome.tabs.get(tabId)).status === 'complete') {
            settle(true)
        }
        if (!(await loaded)) {
            return null
        }
        await delay(SETTLE_MS)
        const tab = await chrome.tabs.get(tabId)
        return { url: tab.url, title: tab.title }
    } finally {
        clearTimeout(timer)
        chrome.tabs.onUpdated.removeListener(onUpdated)
    }
}

const inPage = (tabId: number) =>
    runInTab<PageSnapshotContentScriptInterface>(tabId)

/** Page copies: taken on saving, annotating and visiting saved pages */
export function setupPageVersions(deps: {
    auth: SupabaseAuthService
    /** True while nothing may be sent to the signed in account */
    isHeld: () => Promise<boolean>
    pages: PageIndexingBackground
    /** The model the user chose, on their server or with their own key */
    askModel: AskModel
    /** Lights the dot which says there is something new to read */
    notify: () => Promise<unknown>
}) {
    const { pages } = deps
    const settings = createPageVersionSettings(chrome.storage.local)
    const passedOver = async (): Promise<{ [url: string]: number }> =>
        (await chrome.storage.local.get(PASSED_OVER))[PASSED_OVER] ?? {}
    const watches = new WatchStorage({
        storageManager: pages.options.storageManager,
        getCopies: () => pages.persistentStorage.getAllPageVersions(),
        // A newly watched page need not wait for the next round
        onChange: () =>
            chrome.alarms.create(GRAB_ALARM, {
                delayInMinutes: 1,
                periodInMinutes: GRAB_EVERY_MINUTES,
            }),
    })
    const pageVersions = new PageVersionsBackground({
        watches,
        onAlert: deps.notify,
        storage: pages.persistentStorage,
        captureTab: (tabId) => inPage(tabId).capturePageSnapshot(),
        getLoadId: (tabId) => inPage(tabId).getPageLoadId(),
        remote: new SupabasePageVersions({
            auth: deps.auth,
            isHeld: deps.isHeld,
        }),
        settings,
        // The model is only asked if wanted, as it is sent page text
        worthKeeping: async ({ url, watch, ...change }) => {
            // Saying what to look for is asking the model to look
            const ask =
                watch?.lookFor.length ||
                (await settings.get('judgeChanges')) === true
                    ? deps.askModel
                    : undefined
            const decision = await worthCopying(change, ask, watch)
            console.log(
                decision.keep ? 'Copying a change' : 'Passed over a change',
                decision.note ?? '',
                url,
            )
            return decision
        },
        passedOver: {
            at: async (normalizedUrl) => (await passedOver())[normalizedUrl],
            add: async (normalizedUrl) =>
                chrome.storage.local.set({
                    [PASSED_OVER]: {
                        ...(await passedOver()),
                        [normalizedUrl]: Date.now(),
                    },
                }),
        },
        isSaved: (url) => pages.storage.pageExists(url),
        getFrontTab: async () => {
            const [tab] = await chrome.tabs.query({
                active: true,
                lastFocusedWindow: true,
            })
            return /^https?:/.test(tab?.url)
                ? { id: tab.id, url: tab.url }
                : null
        },
        openViewer: (hash) =>
            chrome.tabs.create({
                url: `${chrome.runtime.getURL('snapshot.html')}#${hash}`,
            }),
    })

    pages.options.keepPageVersion = (tabId, fullUrl, highlightedText) =>
        pageVersions.capture(tabId, fullUrl, highlightedText)
    pages.options.getViewedCopy = async (tabId) => {
        const tab = await chrome.tabs.get(tabId).catch(() => null)
        return parseViewerAddress(tab?.url, chrome.runtime)?.id ?? null
    }

    const lastCopyAt = async (url: string) => {
        const newest = await pages.persistentStorage.getLatestPageVersion(url)
        return newest ? +newest.capturedAt : null
    }
    const grabber = new PageGrabber({
        listPages: () =>
            pages.options.storageManager.collection('pages').findObjects({}),
        lastCopyAt,
        watched: () => watches.watchedPages(),
        everything: isOn,
        openTab: async (url) => {
            const tab = await chrome.tabs.create({ url, active: false })
            await chrome.tabs.update(tab.id, { muted: true })
            return tab.id
        },
        waitForLoad,
        closeTab: (tabId) => chrome.tabs.remove(tabId).catch(() => {}),
        saveText: (tabId, fullUrl) => pages.indexPage({ tabId, fullUrl }),
        saveCopy: async (tabId, { url, fullUrl }) => {
            const before = await lastCopyAt(url)
            await pageVersions.visited(tabId, fullUrl)
            await pageVersions.archiving
            return (await lastCopyAt(url)) !== before
        },
        mayCopy: async () => ({
            first: (await settings.get('copyOnVisit')) !== false,
            again: (await settings.get('copyWhenChanged')) !== false,
        }),
        tried: {
            get: async () =>
                (await chrome.storage.local.get(GRAB_TRIED))[GRAB_TRIED] ?? {},
            set: (tried) => chrome.storage.local.set({ [GRAB_TRIED]: tried }),
        },
    })

    // Watches can arrive from another device, so rounds always come. One with
    // nothing watched and the setting off opens nothing
    const schedule = async () => {
        // Made only if missing, or each start would put the next round off
        if (!(await chrome.alarms.get(GRAB_ALARM))) {
            await chrome.alarms.create(GRAB_ALARM, {
                delayInMinutes: 1,
                periodInMinutes: GRAB_EVERY_MINUTES,
            })
        }
    }
    chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'local' && changes['pageVersions.grabInBackground']) {
            if (changes['pageVersions.grabInBackground'].newValue !== true) {
                grabber.stop()
            }
        }
    })
    void schedule()

    async function isOn() {
        return (await settings.get('grabInBackground')) === true
    }

    const grabRound = async () => {
        const counts = await keepWorkerAlive(grabber.run(GRAB_PAGES), {
            runtimeAPI: chrome.runtime,
        })
        if (counts.opened) {
            console.log('Read saved pages again', counts)
        }
    }

    chrome.tabs.onUpdated.addListener((tabId, { status }, tab) => {
        if (status !== 'complete' || tab.incognito) {
            return
        }
        if (!/^https?:/.test(tab.url) || isMemexPageAPdf({ url: tab.url })) {
            return
        }
        // Left a moment to draw itself, and only if still on the same page
        setTimeout(async () => {
            const now = await chrome.tabs.get(tabId).catch(() => null)
            if (now?.url === tab.url && !grabber.owns(tabId)) {
                const moved = await pages.findMovedPage(normalizeUrl(tab.url))
                await pageVersions.visited(tabId, moved?.fullUrl ?? tab.url)
            }
        }, 3000)
    })

    return { pageVersions, grabRound }
}
