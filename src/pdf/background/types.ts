export interface PDFRemoteInterface {
    openPdfViewerForNextPdf(): Promise<void>
    doNotOpenPdfViewerForNextPdf(): Promise<void>
    getTempPdfAccessUrl(
        uploadId: string,
    ): Promise<
        | { status: 'available'; url: string }
        | { status: 'unavailable'; capability: 'pdf-storage' }
    >
    getStoredCopyUrl(fileUrl: string): Promise<string | null>
}
