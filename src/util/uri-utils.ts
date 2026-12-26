import { isUrlPDFViewerUrl } from 'src/pdf/util'
import { parseViewerAddress } from 'src/page-versions/viewer/address'

/**
 * Some URLs, like those of the PDF viewer, hide away the underlying resource's URL.
 * This function will detect special cases and return the underlying resource's URL, if a special case.
 * Should operate like identity function for non-special cases.
 */
export const getUnderlyingResourceUrl = (
    url: string,
    browserAPIs: { runtimeAPI: typeof chrome.runtime } = {
        runtimeAPI: chrome.runtime,
    },
) => {
    if (isUrlPDFViewerUrl(url, browserAPIs)) {
        return new URL(url).searchParams.get('file')
    }

    return parseViewerAddress(url, browserAPIs.runtimeAPI)?.url ?? url
}

export const resolveTabUrl = (tab) => {
    if (tab) {
        tab.url = getUnderlyingResourceUrl(tab.url)
    }
    return tab
}
