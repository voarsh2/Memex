import {
    StorageModule,
    StorageModuleConfig,
} from '@worldbrain/storex-pattern-modules/ts'
import {
    PERSISTENT_STORAGE_COLLECTIONS,
    PERSISTENT_STORAGE_VERSIONS,
} from 'src/storage/constants'
import { StoredContentType } from './types'
import type { PageVersion } from 'src/page-versions/types'

const pageVersionsSchema = (
    version: Date,
    moreIndices: Array<{ field: string }> = [],
    moreFields: {
        [name: string]: { type: 'string' | 'boolean'; optional: true }
    } = {},
) => ({
    version,
    fields: {
        id: { type: 'string' as const },
        normalizedUrl: { type: 'string' as const },
        textHash: { type: 'string' as const },
        capturedAt: { type: 'timestamp' as const },
        title: { type: 'string' as const },
        text: { type: 'text' as const },
        archive: { type: 'blob' as const, optional: true },
        pending: { type: 'int' as const },
        ...moreFields,
    },
    indices: [
        { field: 'id', pk: true },
        { field: 'normalizedUrl' },
        { field: 'pending' },
        ...moreIndices,
    ],
})

/** Without content once removed to save space */
export interface PdfFile {
    uploadId: string
    content?: Blob | null
    capturedAt?: Date | null
    /** The server would not take it */
    refused?: boolean
}

export default class PersistentPageStorage extends StorageModule {
    getConfig = (): StorageModuleConfig => ({
        collections: {
            [PERSISTENT_STORAGE_COLLECTIONS.docContent]: {
                version: PERSISTENT_STORAGE_VERSIONS[0].version,
                fields: {
                    normalizedUrl: { type: 'string' },
                    storedContentType: { type: 'string' },
                    content: { type: 'json' },
                },
                indices: [{ field: 'normalizedUrl' }],
            },
            [PERSISTENT_STORAGE_COLLECTIONS.pdfFiles]: {
                version: PERSISTENT_STORAGE_VERSIONS[4].version,
                fields: {
                    uploadId: { type: 'string' },
                    content: { type: 'blob', optional: true },
                    capturedAt: { type: 'timestamp', optional: true },
                    refused: { type: 'boolean', optional: true },
                },
                indices: [{ field: 'uploadId', pk: true }],
            },
            // A page as it looked when someone saved or annotated it
            [PERSISTENT_STORAGE_COLLECTIONS.pageVersions]: {
                // Its words are indexed, so that search can look in copies
                ...pageVersionsSchema(
                    PERSISTENT_STORAGE_VERSIONS[2].version,
                    [{ field: 'text' }],
                    {
                        changeNote: { type: 'string', optional: true },
                        // The change is one the page is watched for
                        alert: { type: 'boolean', optional: true },
                    },
                ),
                history: [
                    pageVersionsSchema(PERSISTENT_STORAGE_VERSIONS[1].version),
                ],
            },
        },
        operations: {
            createPageVersion: {
                operation: 'createObject',
                collection: PERSISTENT_STORAGE_COLLECTIONS.pageVersions,
            },
            findPageVersion: {
                operation: 'findObject',
                collection: PERSISTENT_STORAGE_COLLECTIONS.pageVersions,
                args: { id: '$id:string' },
            },
            findPageVersionsByUrl: {
                operation: 'findObjects',
                collection: PERSISTENT_STORAGE_COLLECTIONS.pageVersions,
                args: { normalizedUrl: '$normalizedUrl:string' },
            },
            findAllPageVersions: {
                operation: 'findObjects',
                collection: PERSISTENT_STORAGE_COLLECTIONS.pageVersions,
                args: {},
            },
            findPendingPageVersions: {
                operation: 'findObjects',
                collection: PERSISTENT_STORAGE_COLLECTIONS.pageVersions,
                args: { pending: 1 },
            },
            createPdfFile: {
                operation: 'createObject',
                collection: PERSISTENT_STORAGE_COLLECTIONS.pdfFiles,
            },
            findPdfFile: {
                operation: 'findObject',
                collection: PERSISTENT_STORAGE_COLLECTIONS.pdfFiles,
                args: { uploadId: '$uploadId:string' },
            },
            findAllPdfFiles: {
                operation: 'findObjects',
                collection: PERSISTENT_STORAGE_COLLECTIONS.pdfFiles,
                args: {},
            },
            updatePdfFileContent: {
                operation: 'updateObjects',
                collection: PERSISTENT_STORAGE_COLLECTIONS.pdfFiles,
                args: [
                    { uploadId: '$uploadId:string' },
                    { content: '$content:blob' },
                ],
            },
            updatePdfFileCapturedAt: {
                operation: 'updateObjects',
                collection: PERSISTENT_STORAGE_COLLECTIONS.pdfFiles,
                args: [
                    { uploadId: '$uploadId:string' },
                    { capturedAt: '$capturedAt:timestamp' },
                ],
            },
            updatePdfFileRefused: {
                operation: 'updateObjects',
                collection: PERSISTENT_STORAGE_COLLECTIONS.pdfFiles,
                args: [
                    { uploadId: '$uploadId:string' },
                    { refused: '$refused:boolean' },
                ],
            },
            removePdfFile: {
                operation: 'deleteObjects',
                collection: PERSISTENT_STORAGE_COLLECTIONS.pdfFiles,
                args: { uploadId: '$uploadId:string' },
            },
            updatePageVersion: {
                operation: 'updateObjects',
                collection: PERSISTENT_STORAGE_COLLECTIONS.pageVersions,
                args: [
                    { id: '$id:string' },
                    { pending: '$pending:int', archive: '$archive:blob' },
                ],
            },
            deletePageVersion: {
                operation: 'deleteObjects',
                collection: PERSISTENT_STORAGE_COLLECTIONS.pageVersions,
                args: { id: '$id:string' },
            },
            deletePageVersionsByUrl: {
                operation: 'deleteObjects',
                collection: PERSISTENT_STORAGE_COLLECTIONS.pageVersions,
                args: { normalizedUrl: '$normalizedUrl:string' },
            },
            deleteDocContentByUrl: {
                operation: 'deleteObjects',
                collection: PERSISTENT_STORAGE_COLLECTIONS.docContent,
                args: { normalizedUrl: '$normalizedUrl:string' },
            },
            createDocContent: {
                operation: 'createObject',
                collection: PERSISTENT_STORAGE_COLLECTIONS.docContent,
            },
            findDocContentByUrl: {
                operation: 'findObject',
                collection: PERSISTENT_STORAGE_COLLECTIONS.docContent,
                args: {
                    normalizedUrl: '$normalizedUrl:string',
                },
            },
            updateDocContent: {
                operation: 'updateObjects',
                collection: PERSISTENT_STORAGE_COLLECTIONS.docContent,
                args: [
                    { normalizedUrl: '$normalizedUrl:string' },
                    {
                        content: '$content:json',
                        storedContentType: '$storedContentType:string',
                    },
                ],
            },
        },
    })

    async getPageVersion(id: string): Promise<PageVersion | null> {
        return this.operation('findPageVersion', { id })
    }

    /** Newest first */
    async getPageVersions(normalizedUrl: string): Promise<PageVersion[]> {
        const found: PageVersion[] = await this.operation(
            'findPageVersionsByUrl',
            { normalizedUrl },
        )
        return found.sort((a, b) => +b.capturedAt - +a.capturedAt)
    }

    async getLatestPageVersion(
        normalizedUrl: string,
    ): Promise<PageVersion | null> {
        return (await this.getPageVersions(normalizedUrl))[0] ?? null
    }

    /** A version never changes, apart from where its archive is */
    async putPageVersion(version: PageVersion) {
        if (await this.getPageVersion(version.id)) {
            await this.setPageVersionArchive({
                id: version.id,
                pending: version.pending,
                archive: version.archive ?? null,
            })
        } else {
            await this.operation('createPageVersion', { ...version })
        }
    }

    async setPageVersionArchive(params: {
        id: string
        pending: 0 | 1
        archive: Blob | null
    }) {
        await this.operation('updatePageVersion', {
            id: params.id,
            pending: params.pending,
            archive: params.archive,
        })
    }

    async deletePageVersion(id: string) {
        await this.operation('deletePageVersion', { id })
    }

    /** For a deleted page: what it showed must not stay behind */
    async deletePageContent(normalizedUrl: string) {
        await this.operation('deletePageVersionsByUrl', { normalizedUrl })
        await this.operation('deleteDocContentByUrl', { normalizedUrl })
    }

    async getAllPageVersions(): Promise<PageVersion[]> {
        return this.operation('findAllPageVersions', {})
    }

    async getPendingPageVersions(): Promise<PageVersion[]> {
        return this.operation('findPendingPageVersions', {})
    }

    async createOrUpdatePage(params: {
        normalizedUrl: string
        storedContentType: StoredContentType
        content: any
    }) {
        const existing = await this.operation('findDocContentByUrl', params)
        if (existing) {
            await this.operation('updateDocContent', params)
        } else {
            await this.operation('createDocContent', params)
        }
    }

    async findPdfFile(uploadId: string): Promise<PdfFile | null> {
        return this.operation('findPdfFile', { uploadId })
    }

    async getAllPdfFiles(): Promise<PdfFile[]> {
        return this.operation('findAllPdfFiles', {})
    }

    async storePdfFile(
        uploadId: string,
        content: Blob | null,
        capturedAt?: number,
    ) {
        const date = capturedAt == null ? undefined : new Date(capturedAt)
        const existing = await this.findPdfFile(uploadId)
        if (!existing) {
            await this.operation('createPdfFile', {
                uploadId,
                content,
                capturedAt: date,
            })
            return
        }
        await this.operation('updatePdfFileContent', { uploadId, content })
        // The earliest is when it was captured: a device which fetched the
        // file before its date arrived has only that of the download
        if (date && !(existing.capturedAt && existing.capturedAt <= date)) {
            await this.operation('updatePdfFileCapturedAt', {
                uploadId,
                capturedAt: date,
            })
        }
    }

    /** Frees the space, keeping the row, so that it is not fetched again */
    async unloadPdfFile(uploadId: string) {
        await this.operation('updatePdfFileContent', {
            uploadId,
            content: null,
        })
    }

    async setPdfFileRefused(uploadId: string, refused: boolean) {
        await this.operation('updatePdfFileRefused', { uploadId, refused })
    }

    /** For a deleted page */
    async removePdfFile(uploadId: string) {
        await this.operation('removePdfFile', { uploadId })
    }
}
