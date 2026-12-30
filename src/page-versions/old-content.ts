import { parseViewerAddress } from './viewer/address'
import { originalOfArchived } from './web-archive'

/** An earlier state of a page, shown in a tab in place of the page itself */
export interface OldContent {
    /** The stored copy being shown, if it is one of ours */
    copyId: string | null
}

export function findOldContent(
    tabUrl: string | undefined,
    savingUrl: string,
    runtimeAPI: typeof chrome.runtime,
): OldContent | null {
    const viewer = parseViewerAddress(tabUrl, runtimeAPI)
    if (viewer) {
        return { copyId: viewer.id }
    }
    // A capture being saved in its own right is the page itself
    const onCapture =
        originalOfArchived(tabUrl) && !originalOfArchived(savingUrl)
    return onCapture ? { copyId: null } : null
}
