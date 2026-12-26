import type { PersonalCloudMediaBackend } from '@worldbrain/memex-common/ts/personal-cloud/backend/types'
import type { PdfUploadServiceInterface } from '@worldbrain/memex-common/ts/pdf/uploads/types'
import {
    mediaPath,
    ServerError,
} from '@worldbrain/memex-common/ts/sync-server/client'
import type { SupabaseAuthService } from '@worldbrain/memex-common/ts/sync-server/auth'
import type { SupabasePersonalCloudBackend } from './backend'

/** How long a link to a stored PDF works */
const LINK_SECONDS = 60 * 60

/** Too large, or a type the server does not take: sending again is no use */
const isRefused = (err: unknown) =>
    err instanceof ServerError && /\b41[35]\b/.test(`${err.status} ${err.body}`)

/** The files the sync engine asks to have sent or fetched */
export class SupabaseMediaBackend implements PersonalCloudMediaBackend {
    /** The engine asks for many at once; they are sent one at a time */
    private uploading: Promise<unknown> = Promise.resolve()

    constructor(
        private deps: {
            auth: SupabaseAuthService
            backend: SupabasePersonalCloudBackend
        },
    ) {}

    uploadToMedia: PersonalCloudMediaBackend['uploadToMedia'] = (params) => {
        const upload = this.uploading.then(async () => {
            const access = await this.deps.auth.getAccess()
            if (!access) {
                throw new Error('Not signed in to the sync server')
            }
            const info: any = params.changeInfo
            const id: string = info.normalizedUrl ?? info.hostname
            const path = await mediaPath(access.userId, info.type, id)
            const { mediaObject } = params
            try {
                await access.client.upload(
                    access.token,
                    path,
                    mediaObject,
                    params.contentType ||
                        (mediaObject instanceof Blob && mediaObject.type) ||
                        'text/plain;charset=UTF-8',
                )
                // Tells other devices that there is a file to fetch
                await this.deps.backend.recordMedia(info.type, id, path)
            } catch (err) {
                if (!isRefused(err)) {
                    await this.deps.backend.noteUnsentFile(info.type, id)
                }
                throw err
            }
        })
        this.uploading = upload.catch(() => {})
        return upload
    }

    downloadFromMedia: PersonalCloudMediaBackend['downloadFromMedia'] = async ({
        path,
    }) => {
        const fetched = this.deps.backend.files.take(path)
        if (fetched) {
            return fetched
        }
        const access = await this.deps.auth.getAccess()
        return access ? access.client.download(access.token, path) : null
    }
}

/** The original files of PDFs opened from disk */
export class SupabasePdfUploads implements PdfUploadServiceInterface {
    constructor(private deps: { auth: SupabaseAuthService }) {}

    private async signedIn() {
        const access = await this.deps.auth.getAccess()
        if (!access) {
            return null
        }
        const path = (uploadId: string) =>
            mediaPath(access.userId, 'pdf', uploadId)
        return { ...access, path }
    }

    // There are no tokens to hand out: the upload ID stands in for one
    getUploadToken: PdfUploadServiceInterface['getUploadToken'] = async ({
        uploadId,
    }) =>
        (await this.signedIn())
            ? { error: null, token: uploadId }
            : { error: 'not-authenticated' }

    uploadPdfContent: PdfUploadServiceInterface['uploadPdfContent'] = async ({
        token,
        content,
    }) => {
        const access = await this.signedIn()
        if (!access) {
            return { error: 'not-authenticated' }
        }
        await access.client.upload(
            access.token,
            await access.path(token),
            content instanceof Uint8Array ? new Blob([content]) : content,
            'application/pdf',
        )
        return { error: null }
    }

    uploadPdf: PdfUploadServiceInterface['uploadPdf'] = async (params) => {
        const content =
            typeof params.pdfFile === 'string'
                ? await (await fetch(params.pdfFile)).blob()
                : params.pdfFile
        return this.uploadPdfContent({ token: params.uploadId, content })
    }

    /** The token given back is a link to the file */
    getDownloadToken: PdfUploadServiceInterface['getDownloadToken'] = async ({
        uploadId,
    }) => {
        const access = await this.signedIn()
        if (!access) {
            return { error: 'not-authenticated' }
        }
        const url = await access.client.link(
            access.token,
            await access.path(uploadId),
            LINK_SECONDS,
        )
        return url
            ? { error: null, token: url, url }
            : { error: 'id-does-not-exist' }
    }
}
