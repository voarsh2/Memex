export interface PDFRemoteInterface {
    openPdfViewerForNextPdf(): Promise<void>
    doNotOpenPdfViewerForNextPdf(): Promise<void>
    getStoredCopyUrl(fileUrl: string): Promise<string | null>
}
