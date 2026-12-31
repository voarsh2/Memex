export interface PdfUploadServiceInterface {
    getUploadToken(
        params: Pick<PdfUploadParams, 'uploadId'>,
    ): Promise<
        | { error: null; token: string }
        | Exclude<RequestPdfUploadResult, { error: null }>
    >
    getDownloadToken(
        params: Pick<PdfUploadParams, 'uploadId'> & { listId?: string },
    ): Promise<RequestPdfDownloadResult>
    uploadPdfContent(params: {
        token: string
        content: Blob | Uint8Array
        capturedAt?: number
    }): Promise<{ error: null | string }>
    uploadPdf(
        params: PdfUploadParams,
    ): Promise<
        | { error: null | string }
        | Exclude<RequestPdfUploadResult, { error: null }>
    >
}

export interface PdfUploadTokenService {
    requestUpload(
        params: Pick<PdfUploadParams, 'uploadId'>,
    ): Promise<RequestPdfUploadResult>
    requestDownload(
        params: Pick<PdfUploadParams, 'uploadId'> & { listId?: string },
    ): Promise<RequestPdfDownloadResult>
}
export type PdfUploadParams = {
    uploadId: string
    pdfFile: Blob | string
}

export interface PdfUploadBackendInterface {
    requestUpload(
        params: Pick<PdfUploadParams, 'uploadId'>,
    ): Promise<RequestPdfUploadResult>
    requestDownload(
        params: Pick<PdfUploadParams, 'uploadId'> & { listId?: string },
    ): Promise<RequestPdfDownloadResult>
}

export type RequestPdfSuccessResult = {
    error: null
    token: string // JWT containing PdfUploadTokenData/PdfDownloadTokenData
    url?: string // Where to fetch the file, if not from Memex's worker
}

export type RequestPdfDownloadResult =
    | RequestPdfSuccessResult
    | { error: 'id-does-not-exist' }
    | { error: 'not-authenticated' }
    | { error: 'unavailable' }

export type RequestPdfUploadResult =
    | RequestPdfSuccessResult
    | { error: 'id-exists' }
    | { error: 'not-authenticated' }
    | { error: 'unavailable' }

export type PdfUploadTokenData = {
    type: 'upload'
    uploadId: string
}
export type PdfUpdateUploadStatusTokenData = {
    type: 'update-upload-status'
    uploadId: string
    status: 'success' | 'conflict'
}
export type PdfGetUploadStatusTokenData = {
    type: 'get-upload-status'
    uploadId: string
}
export type PdfGetUploadStatusResult = {
    error: null
    status: string
}
export type PdfDownloadTokenData = {
    type: 'download'
    uploadId: string
}
