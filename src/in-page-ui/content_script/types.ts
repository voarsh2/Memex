import type { PageSnapshotContentScriptInterface } from 'src/page-versions/types'
import type { RawPageContent } from '@worldbrain/memex-common/ts/page-indexing/content-extraction/types'
import type {
    InPageUIRibbonAction,
    SidebarActionOptions,
} from '../shared-state/types'
import type { ExtractedPDFData } from '@worldbrain/memex-common/ts/page-indexing/types'
import type {
    UnifiedAnnotation,
    UnifiedList,
} from 'src/annotations/cache/types'

export interface InPageUIContentScriptRemoteInterface
    extends PageSnapshotContentScriptInterface {
    showSidebar(options?: SidebarActionOptions): Promise<void>

    // Ribbon
    showRibbon(options?: { action?: InPageUIRibbonAction }): Promise<void>
    insertRibbon(): Promise<void>
    removeRibbon(): Promise<void>
    reloadRibbon(): Promise<void>
    updateRibbon(): Promise<void>
    insertOrRemoveRibbon(): Promise<void>
    testIfSidebarSetup: () => Promise<void>

    // Tooltip
    showContentTooltip(): Promise<void>
    insertTooltip(): Promise<void>
    toggleTooltipState(state: boolean): Promise<void>
    removeTooltip(): Promise<void>
    insertOrRemoveTooltip(): Promise<void>

    /** Scroll to where reading got to, once the page knows */
    resumeReading(): Promise<void>

    // Highlights
    goToHighlight(
        annotationCacheId: UnifiedAnnotation['localId'],
    ): Promise<void>
    removeHighlights(): Promise<void>
    createHighlight(
        shouldShare: boolean,
        shouldCopyLink: boolean,
    ): Promise<void>
    saveImageAsNewNote(imageData: string): Promise<void>
    analyseImageAsWithAI(imageData: string): Promise<void>

    teardownContentScripts(): Promise<void>
    handleHistoryStateUpdate(tabId: number): Promise<void>
    extractRawPageContent: () => Promise<RawPageContent>

    // Cache updates
    addListToCache(params: {
        list: UnifiedList<'user-list' | 'page-link'>
    }): Promise<void>
    removeListFromCache(params: { localListId: number }): Promise<void>
    /** A note's page copy is taken after the note is saved */
    setNotePageVersion(params: {
        localId: string
        pageVersionId: string
    }): Promise<void>

    /**
     * Acts as a way for the BG script to check if the content script is
     * available on a given tab. Should throw error if not.
     */
    confirmTabScriptLoaded(): Promise<void>
}

export interface InPDFPageUIContentScriptRemoteInterface {
    extractPDFContents(): Promise<ExtractedPDFData | null>
    getObjectUrlForPdf(): Promise<{ objectUrl: string }>
    setPdfUploadState(isUploading: boolean): Promise<void>
}
