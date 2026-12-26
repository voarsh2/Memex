import { normalizeUrl } from '@worldbrain/memex-common/ts/url-utils/normalize'

/**
 * The text of a page: from the tab showing it, which has what the user sees,
 * else from their saved copy, else by fetching it
 */
export function createPageTextGetter(deps: {
    browserAPIs: typeof chrome
    getStoredText: (url: string) => Promise<string | null | undefined>
    fetchText: (url: string) => Promise<string | null>
}) {
    return async (url: string, tab?: { id?: number; url?: string }) => {
        try {
            if (tab?.url && normalizeUrl(tab.url) === normalizeUrl(url)) {
                const [frame] = await deps.browserAPIs.scripting.executeScript({
                    target: { tabId: tab.id },
                    func: () => document.body.innerText,
                })
                if (frame?.result) {
                    return frame.result as string
                }
            }
            return (
                (await deps.getStoredText(url)) || (await deps.fetchText(url))
            )
        } catch (err) {
            console.error('Could not read the page for the AI', err)
            return null
        }
    }
}
