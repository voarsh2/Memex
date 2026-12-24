import { CLOUDFLARE_WORKER_URLS } from '../../content-sharing/storage/constants'
import type { dataUrlToBlob } from '../../utils/blob-to-data-url'
import { UPLOAD_PDF_ROUTE } from './constants'
import type {
    PdfUploadServiceInterface,
    RequestPdfSuccessResult,
    PdfUploadTokenService,
} from './types'

export class PdfUploadService implements PdfUploadServiceInterface {
    private workerUrl: string

    constructor(
        public options: {
            tokenService: PdfUploadTokenService
            dataUrlToBlob: typeof dataUrlToBlob
            env: 'dev' | 'staging' | 'production'
        },
    ) {
        this.workerUrl =
            options.env === 'production'
                ? CLOUDFLARE_WORKER_URLS.production
                : CLOUDFLARE_WORKER_URLS.staging
    }

    private fetchCloudFlare = (path: string, init: RequestInit) =>
        fetch(this.workerUrl + path, init)

    getUploadToken: PdfUploadServiceInterface['getUploadToken'] = async (
        params,
    ) => {
        return this.options.tokenService.requestUpload({
            uploadId: params.uploadId,
        })
    }

    getDownloadToken: PdfUploadServiceInterface['getDownloadToken'] = async (
        params,
    ) => {
        return this.options.tokenService.requestDownload({
            uploadId: params.uploadId,
            listId: params.listId,
        })
    }

    uploadPdfContent: PdfUploadServiceInterface['uploadPdfContent'] = async (
        params,
    ) => {
        const uploadPdfResult = await this.fetchCloudFlare(
            UPLOAD_PDF_ROUTE + `?token=${params.token}`,
            {
                method: 'POST',
                body:
                    params.content instanceof Uint8Array
                        ? new Blob([params.content])
                        : params.content,
            },
        )
        return uploadPdfResult.json()
    }

    uploadPdf: PdfUploadServiceInterface['uploadPdf'] = async (params) => {
        const blob =
            params.pdfFile instanceof Blob
                ? params.pdfFile
                : this.options.dataUrlToBlob(params.pdfFile)

        const uploadRequestResult = await this.getUploadToken(params)
        if (uploadRequestResult.error) {
            return uploadRequestResult
        }
        const { token } = uploadRequestResult as RequestPdfSuccessResult
        const uploadPdfResult = await this.uploadPdfContent({
            token,
            content: blob,
        })
        return uploadPdfResult
    }
}
