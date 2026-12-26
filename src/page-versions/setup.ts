import { isMemexPageAPdf } from '@worldbrain/memex-common/ts/page-indexing/utils'
import { normalizeUrl } from '@worldbrain/memex-common/ts/url-utils/normalize'
import type { PageIndexingBackground } from 'src/page-indexing/background'
import type { SupabaseAuthService } from '@worldbrain/memex-common/ts/sync-server/auth'
import { SupabasePageVersions } from 'src/sync/server/page-versions'
import { runInTab } from 'src/util/webextensionRPC'
import { PageVersionsBackground } from './background'
import { createPageVersionSettings } from './settings'
import type { PageSnapshotContentScriptInterface } from './types'
import { parseViewerAddress } from './viewer/address'

declare const chrome: any

const inPage = (tabId: number) =>
    runInTab<PageSnapshotContentScriptInterface>(tabId)

/** Page copies: taken on saving, annotating and visiting saved pages */
export function setupPageVersions(deps: {
    auth: SupabaseAuthService
    /** True while nothing may be sent to the signed in account */
    isHeld: () => Promise<boolean>
    pages: PageIndexingBackground
}) {
    const { pages } = deps
    const pageVersions = new PageVersionsBackground({
        storage: pages.persistentStorage,
        captureTab: (tabId) => inPage(tabId).capturePageSnapshot(),
        getLoadId: (tabId) => inPage(tabId).getPageLoadId(),
        remote: new SupabasePageVersions({
            auth: deps.auth,
            isHeld: deps.isHeld,
        }),
        settings: createPageVersionSettings(chrome.storage.local),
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
            if (now?.url === tab.url) {
                const moved = await pages.findMovedPage(normalizeUrl(tab.url))
                await pageVersions.visited(tabId, moved?.fullUrl ?? tab.url)
            }
        }, 3000)
    })

    return pageVersions
}
