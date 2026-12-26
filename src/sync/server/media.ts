import type { PersonalCloudMediaBackend } from '@worldbrain/memex-common/ts/personal-cloud/backend/types'
import type { PdfUploadServiceInterface } from '@worldbrain/memex-common/ts/pdf/uploads/types'
import {
    mediaPath,
    ServerError,
} from '@worldbrain/memex-common/ts/sync-server/client'
import type { SupabaseAuthService } from '@worldbrain/memex-common/ts/sync-server/auth'
import type { SupabasePersonalCloudBackend } from './backend'
import { accountKey } from './account'

/** How long a link to a stored PDF works */
const LINK_SECONDS = 60 * 60

/** Too large, or a type the server does not take: sending again is no use */
const isRefused = (err: unknown) =>
    err instanceof ServerError && /\b41[35]\b/.test(`${err.status} ${err.body}`)

async function announceMedia(
    backend: SupabasePersonalCloudBackend,
    access: Awaited<ReturnType<SupabaseAuthService['getAccess']>>,
    kind: string,
    id: string,
    path: string,
) {
    if (!access) {
        return
    }
    try {
        await backend.recordMedia(kind, id, path, access)
    } catch (err) {
        // The file upload succeeded. The backend has stored a durable
        // notification checkpoint, so retrying the whole file upload here
        // would only duplicate work.
        console.warn('Could not announce uploaded media', {
            kind,
            id,
            error: err,
        })
    }
}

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
            } catch (err) {
                if (!isRefused(err)) {
                    await this.deps.backend.noteUnsentFile(info.type, id)
                }
                throw err
            }
            // Tells other devices that there is a file to fetch. A failed
            // notification is retried as its own durable checkpoint; it must
            // not make the already-uploaded file look unsent.
            await announceMedia(this.deps.backend, access, info.type, id, path)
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
    constructor(
        private deps: {
            auth: SupabaseAuthService
            backend: SupabasePersonalCloudBackend
        },
    ) {}

    private async signedIn(uploadId?: string) {
        const access = await this.deps.auth.getAccess()
        if (!access) {
            return null
        }
        const path = (uploadId: string) =>
            mediaPath(access.userId, 'pdf', uploadId)
        return {
            ...access,
            path,
            uploadToken:
                uploadId === undefined
                    ? undefined
                    : JSON.stringify({
                          account: accountKey(access),
                          uploadId,
                      }),
        }
    }

    // There are no tokens to hand out: the upload ID stands in for one
    getUploadToken: PdfUploadServiceInterface['getUploadToken'] = async ({
        uploadId,
    }) => {
        const access = await this.signedIn(uploadId)
        return access
            ? { error: null, token: access.uploadToken! }
            : { error: 'not-authenticated' }
    }

    uploadPdfContent: PdfUploadServiceInterface['uploadPdfContent'] = async ({
        token,
        content,
    }) => {
        const access = await this.signedIn()
        if (!access) {
            return { error: 'not-authenticated' }
        }
        let payload: { account?: string; uploadId?: string }
        try {
            payload = JSON.parse(token)
        } catch {
            payload = {}
        }
        const uploadId = payload.uploadId
        if (payload.account !== accountKey(access) || !uploadId) {
            return { error: 'not-authenticated' }
        }
        await access.client.upload(
            access.token,
            await access.path(uploadId),
            content instanceof Uint8Array ? new Blob([content]) : content,
            'application/pdf',
        )
        await announceMedia(
            this.deps.backend,
            access,
            'pdf',
            uploadId,
            await access.path(uploadId),
        )
        return { error: null }
    }

    uploadPdf: PdfUploadServiceInterface['uploadPdf'] = async (params) => {
        const content =
            typeof params.pdfFile === 'string'
                ? await (await fetch(params.pdfFile)).blob()
                : params.pdfFile
        const token = await this.getUploadToken({
            uploadId: params.uploadId,
        })
        if (token.error) {
            return token
        }
        return this.uploadPdfContent({ token: token.token, content })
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
