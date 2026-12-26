/**
 * The viewer's own address says which page it shows, as the PDF viewer's does,
 * so that what is saved there is filed under that page
 */
export function parseViewerAddress(
    url: string,
    runtimeAPI: typeof chrome.runtime,
): { id: string | null; url: string | null } | null {
    if (!url?.startsWith(runtimeAPI.getURL('snapshot.html') + '#')) {
        return null
    }
    const params = new URLSearchParams(url.slice(url.indexOf('#') + 1))
    return { id: params.get('id'), url: params.get('url') }
}
