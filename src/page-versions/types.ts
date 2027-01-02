import type { PageUpdate, Watch, WatchTarget } from 'src/watching/types'
/** What the content script takes from the live page, before files are added */
export interface PageCapture {
    title: string
    /** The text on the page, which tells one version of it from another */
    text: string
    /**
     * rrweb-snapshot's serialised document, as JSON. Messages between the page
     * and the extension can't carry objects nested as deeply as pages are
     */
    tree: string
}

export interface PageSnapshotContentScriptInterface {
    capturePageSnapshot(): Promise<PageCapture>
    /** The same until the tab loads another document */
    getPageLoadId(): Promise<string>
}

export interface PageVersion {
    id: string
    normalizedUrl: string
    textHash: string
    capturedAt: Date
    title: string
    text: string
    /** What changed since the copy before, where that was said to matter */
    changeNote?: string
    /** The change is one the page is watched for */
    alert?: boolean
    /** Gone once the server holds it, so the device does not fill up */
    archive?: Blob | null
    /** 1 until the server has it */
    pending: 0 | 1
}

export type RetentionPolicy = { mode: 'all' } | { mode: 'recent'; days: number }

/** Kept in local extension storage, under `pageVersions.` */
export interface PageVersionSettings {
    /** Unless false: take a copy when a page is saved or annotated */
    copyOnSave?: boolean
    /** Unless false: take one on visiting a saved page which has none */
    copyOnVisit?: boolean
    /** Unless false: on a later visit, take another if the text has changed */
    copyWhenChanged?: boolean
    /** Only if true: ask the user's AI model whether a change matters */
    judgeChanges?: boolean
    /** Only if true: open saved pages now and then, as it uses background tabs */
    grabInBackground?: boolean
    /** Which uploaded PDFs are kept on this device */
    pdfRetention?: RetentionPolicy
    /** Which web archives are */
    archiveRetention?: RetentionPolicy
    /** What both were set by, before they were set apart */
    binaryRetention?: RetentionPolicy
}

/** A version, or whichever is newest of a page */
export interface PageVersionRef {
    id?: string
    url?: string
}

export interface PageVersionSummary {
    id: string
    capturedAt: number
}

export interface SavedCopyResult {
    /** False when the page's text is that of a copy already kept */
    isNew: boolean
    capturedAt: number
}

export interface PageVersionsRemoteInterface {
    getWatch(target: WatchTarget): Promise<Watch | null>
    setWatch(args: { target: WatchTarget; watch: Watch | null }): Promise<void>
    /** Changes to show the reader, newest first */
    listUpdates(): Promise<PageUpdate[]>
    dismissDate(args: { pageUrl: string; key: string }): Promise<void>
    recordKeptDate(args: { pageUrl: string; noteUrl: string }): Promise<void>
    listAgenda(args: {
        locale?: string
        query?: string
    }): Promise<import('src/agenda/build-agenda').AgendaCard[]>
    /** Every copy of a page, newest first */
    listPageVersions(url: string): Promise<PageVersionSummary[]>
    /** Keeps the page in the tab in front as it is now. Null if it couldn't */
    saveNewCopy(): Promise<SavedCopyResult | null>
    /** The version's archive as a data URL, as messages can't carry files */
    getPageArchive(args: PageVersionRef): Promise<string | null>
    /** The newest copy holding a highlighted passage, if any does */
    findPageCopy(args: {
        url: string
        quote: string
    }): Promise<PageVersionSummary | null>
    /** Deletes one copy, here and on the server. Notes are kept */
    deletePageVersion(id: string): Promise<void>
    /** Shows a version in a new tab, at the highlighted passage if given */
    openPageVersion(args: PageVersionRef & { quote?: string }): Promise<void>
}
