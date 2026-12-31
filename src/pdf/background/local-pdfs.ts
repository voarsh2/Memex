import { AsyncMutex } from '@worldbrain/memex-common/ts/utils/async-mutex'
import type { PdfUploadServiceInterface } from '@worldbrain/memex-common/ts/pdf/uploads/types'
import type { ContentLocator } from '@worldbrain/memex-common/ts/page-indexing/types'
import { LocationSchemeType } from '@worldbrain/memex-common/ts/personal-cloud/storage/types'
import { ServerError } from '@worldbrain/memex-common/ts/sync-server/client'
import type PageStorage from 'src/page-indexing/background/storage'
import type PersistentPageStorage from 'src/page-indexing/background/persistent-storage'
import type { PdfFile } from 'src/page-indexing/background/persistent-storage'
import { retentionCutoff } from 'src/page-versions/settings'
import type { RetentionPolicy } from 'src/page-versions/types'
import { blobsEqual } from 'src/util/blobs-equal'

/** Storage's own answer for a file over its limit */
const isTooLarge = (err: unknown) =>
    err instanceof ServerError && (err.status === 413 || /"413"/.test(err.body))

export const isUpload = (locator: ContentLocator) =>
    locator.locationScheme === LocationSchemeType.UploadStorage

/**
 * The original files of uploaded PDFs: what is kept of them on this device,
 * and their way to and from the server
 */
export class LocalPdfs {
    /** Pages whose file is being sent */
    private sending = new Set<string>()
    private accountUploads = new AsyncMutex()

    constructor(
        private deps: {
            storage: PersistentPageStorage
            pageStorage: PageStorage
            pdfUploads: PdfUploadServiceInterface
            fetch: typeof fetch
            getNow: () => number
            getRetentionPolicy: () => Promise<RetentionPolicy>
            notify: (notification: {
                title: string
                message: string
            }) => unknown
        },
    ) {}

    /** A link to the server's copy */
    async accessUrl(uploadId: string): Promise<string | null> {
        const result = await this.deps.pdfUploads.getDownloadToken({
            uploadId,
        })
        return ('token' in result && result.url) || null
    }

    private async download(uploadId: string): Promise<Blob | null> {
        const url = await this.accessUrl(uploadId)
        if (!url) {
            return null
        }
        const response = await this.deps.fetch(url)
        if (!response.ok) {
            throw new ServerError(
                `Could not download PDF (${response.status})`,
                response.status,
            )
        }
        return response.blob()
    }

    find(uploadId: string) {
        return this.deps.storage.findPdfFile(uploadId)
    }

    /** The kept file, else the server's, which this does not keep */
    async read(uploadId: string): Promise<Blob | null> {
        return (await this.find(uploadId))?.content ?? this.download(uploadId)
    }

    store(uploadId: string, content: Blob, capturedAt = this.deps.getNow()) {
        return this.deps.storage.storePdfFile(uploadId, content, capturedAt)
    }

    /** The kept file, fetched and kept again if it was removed to save space */
    async ensure(uploadId: string): Promise<Blob | null> {
        const file = await this.find(uploadId)
        if (file?.content) {
            return file.content
        }
        const content = await this.download(uploadId)
        if (content) {
            await this.store(
                uploadId,
                content,
                file?.capturedAt
                    ? +file.capturedAt
                    : await this.uploadDate(uploadId),
            )
        }
        return content
    }

    /** When it was uploaded, for one whose capture date is not known */
    private async uploadDate(uploadId: string): Promise<number | undefined> {
        const locators = await this.deps.pageStorage.findAllLocators()
        return locators.find((l) => isUpload(l) && l.location === uploadId)
            ?.lastVisited
    }

    /**
     * Notes one which the retention setting does not keep here, in place of
     * fetching it. False if it is to be fetched
     */
    async skipOld(uploadId: string, capturedAt?: number) {
        const date = capturedAt ?? (await this.uploadDate(uploadId))
        const cutoff = retentionCutoff(
            await this.deps.getRetentionPolicy(),
            this.deps.getNow(),
        )
        if (!cutoff || !date || date >= +cutoff) {
            return false
        }
        await this.deps.storage.storePdfFile(uploadId, null, date)
        return true
    }

    /** Does nothing while the page's file is already being sent */
    async whileSending(normalizedUrl: string, send: () => Promise<void>) {
        if (this.sending.has(normalizedUrl)) {
            return
        }
        this.sending.add(normalizedUrl)
        try {
            await send()
        } finally {
            this.sending.delete(normalizedUrl)
        }
    }

    async send(uploadId: string, content: Blob, capturedAt?: number) {
        const access = await this.deps.pdfUploads.getUploadToken({ uploadId })
        if (!('token' in access)) {
            throw new Error(`Could not get a PDF upload token: ${access.error}`)
        }
        try {
            const result = await this.deps.pdfUploads.uploadPdfContent({
                token: access.token,
                content,
                capturedAt,
            })
            if (result?.error) {
                throw new Error(`Could not upload PDF: ${result.error}`)
            }
        } catch (err) {
            // Over the server's size limit: sending it again cannot work
            if (isTooLarge(err)) {
                await this.deps.storage.setPdfFileRefused(uploadId, true)
                this.deps.notify({
                    title: 'PDF too large for your server',
                    message: `It is kept on this device only (${Math.ceil(content.size / 1024 / 1024)} MB)`,
                })
            }
            throw err
        }
    }

    setUploadStatus(normalizedUrl: string, status: 'uploaded' | 'uploading') {
        return this.deps.pageStorage.updateLocatorStatus({
            locationScheme: LocationSchemeType.UploadStorage,
            normalizedUrl,
            status,
        })
    }

    /** For an account which has none of them yet */
    async markUnsent() {
        const { uploads, files } = await this.dropDeleted()
        for (const { uploadId, content } of files.values()) {
            if (content) {
                await this.deps.storage.setPdfFileRefused(uploadId, false)
                await this.setUploadStatus(
                    uploads.get(uploadId)!.normalizedUrl,
                    'uploading',
                )
            }
        }
    }

    /** Sends those which have not got there, as their locators say */
    uploadToAccount(): Promise<void> {
        return this.accountUploads.run(async () => {
            const { uploads, files } = await this.dropDeleted()
            for (const file of files.values()) {
                const { uploadId, content, capturedAt, refused } = file
                const { normalizedUrl, status } = uploads.get(uploadId)!
                if (!content || refused || status !== 'uploading') {
                    continue
                }
                await this.whileSending(normalizedUrl, async () => {
                    try {
                        await this.send(
                            uploadId,
                            content,
                            capturedAt && +capturedAt,
                        )
                    } catch (err) {
                        console.warn(`Could not upload PDF ${uploadId}`, err)
                        return
                    }
                    await this.setUploadStatus(normalizedUrl, 'uploaded')
                })
            }
        })
    }

    /** Fetches what the policy keeps here, and removes what it does not */
    async applyRetention(policy: RetentionPolicy) {
        const cutoff = retentionCutoff(policy, this.deps.getNow())
        const { uploads, files } = await this.dropDeleted()
        for (const [uploadId, { lastVisited }] of uploads) {
            const file = files.get(uploadId)
            const content = file?.content
            const capturedAt =
                file?.capturedAt ?? (lastVisited && new Date(lastVisited))
            const wanted = !cutoff || !capturedAt || capturedAt >= cutoff
            try {
                if (wanted && !content) {
                    await this.ensure(uploadId)
                } else if (!wanted && content) {
                    // Only removed once the server is seen to hold the same
                    const served = await this.download(uploadId)
                    if (served && (await blobsEqual(content, served))) {
                        await this.deps.storage.unloadPdfFile(uploadId)
                    }
                }
            } catch (err) {
                console.warn(`Could not fetch or remove PDF ${uploadId}`, err)
            }
        }
    }

    /**
     * Drops the files of deleted pages. Returns the rest, and the locators of
     * the uploads of pages which remain, both by upload ID
     */
    private async dropDeleted() {
        const { pageStorage, storage } = this.deps
        // Read first: a file is stored after its locator, so none listed
        // here can lack one below for having only just been saved
        const stored = await storage.getAllPdfFiles()
        const uploads = new Map<string, ContentLocator>()
        for (const locator of await pageStorage.findAllLocators()) {
            if (
                isUpload(locator) &&
                (await pageStorage.pageExists(locator.normalizedUrl))
            ) {
                uploads.set(locator.location, locator)
            }
        }
        const files = new Map<string, PdfFile>()
        for (const file of stored) {
            if (uploads.has(file.uploadId)) {
                files.set(file.uploadId, file)
            } else {
                await storage.removePdfFile(file.uploadId)
            }
        }
        return { uploads, files }
    }
}
