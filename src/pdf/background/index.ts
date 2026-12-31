import type { PdfUploadServiceInterface } from '@worldbrain/memex-common/ts/pdf/uploads/types'
import type { SyncSettingsStore } from '../../sync-settings/util'
import type PageStorage from '../../page-indexing/background/storage'
import type { PDFRemoteInterface } from './types'
import {
    ContentLocatorFormat,
    ContentLocatorType,
    LocationSchemeType,
} from '@worldbrain/memex-common/ts/personal-cloud/storage/types'
import type { PagePutHandler } from 'src/page-indexing/background/types'
import { runInTab } from 'src/util/webextensionRPC'
import { normalizeUrl } from '@worldbrain/memex-common/ts/url-utils/normalize'
import { findWebLocator } from '../util'
import { STORED_PDF_CACHE, UPLOADED_PDF_ADDRESS } from '../constants'
import type { InPDFPageUIContentScriptRemoteInterface } from 'src/in-page-ui/content_script/types'
import type { ContentIdentifier } from 'src/search'
import type PersistentPageStorage from 'src/page-indexing/background/persistent-storage'
import { blobToDataUrl } from '@worldbrain/memex-common/ts/utils/blob-to-data-url'
import { isUpload, LocalPdfs } from './local-pdfs'
import {
    createPageVersionSettings,
    getRetention,
} from 'src/page-versions/settings'

// Chrome rejects runtime messages at 64 MiB. Data URLs are larger than their
// source bytes, so leave room for the RPC envelope and headers.
const MAX_PDF_DATA_URL_BYTES = 32 * 1024 * 1024

export class PDFBackground {
    static OPEN_PDF_VIEWER_ONE_TIME_KEY =
        '@PDFViewer-should_use_viewer_next_open'

    remoteFunctions: PDFRemoteInterface
    readonly local: LocalPdfs

    constructor(
        private deps: {
            manifestVersion: '2' | '3'
            tabsAPI: typeof chrome.tabs
            storageAPI: typeof chrome.storage
            runtimeAPI: typeof chrome.runtime
            pdfUploads: PdfUploadServiceInterface
            generateUploadId: () => string | number
            syncSettings: SyncSettingsStore<'pdfIntegration'>
            pageStorage: PageStorage
            persistentStorage: PersistentPageStorage
            fetch: typeof fetch
            getNow: () => number
            notify: (notification: {
                title: string
                message: string
            }) => unknown
        },
    ) {
        this.local = new LocalPdfs({
            ...deps,
            storage: deps.persistentStorage,
            getRetentionPolicy: () =>
                getRetention(
                    createPageVersionSettings(deps.storageAPI.local),
                    'pdfRetention',
                ),
        })
        this.remoteFunctions = {
            getStoredCopyUrl: this.getStoredCopyUrl,
            openPdfViewerForNextPdf: async () => {
                await deps.storageAPI.local.set({
                    [PDFBackground.OPEN_PDF_VIEWER_ONE_TIME_KEY]: true,
                })
            },
            doNotOpenPdfViewerForNextPdf: async () => {
                await deps.storageAPI.local.set({
                    [PDFBackground.OPEN_PDF_VIEWER_ONE_TIME_KEY]: false,
                })
            },
        }
    }

    handlePagePut: PagePutHandler = async (event) => {
        if (!event.isPdf) {
            return
        }
        // TODO: Set up PDF auto-upload as a sync setting
        // const isAutoUploadEnabled = await this.deps.syncSettings.pdfIntegration.get(
        //     'shouldAutoUpload',
        // )
        // Not waited for: saving must not depend on the file getting there.
        // One which does not go is tried again when its page is next saved
        this.local
            .whileSending(event.identifier.normalizedUrl, () =>
                this.uploadPdf(event),
            )
            .catch((err) => console.warn('Could not upload PDF', err))
    }

    /**
     * The kept file of a PDF which does not load from its address, as a data
     * URL, since messages carry only JSON. One too big for that is left in
     * Cache Storage, under the returned URL. A server link, if none is kept
     */
    getStoredCopyUrl: PDFRemoteInterface['getStoredCopyUrl'] = async (
        fileUrl,
    ) => {
        // An upload's own address names the file; a web address is looked up
        const uploadId =
            fileUrl.startsWith(UPLOADED_PDF_ADDRESS) &&
            new URL(fileUrl).searchParams.get('upload_id')
        const upload = uploadId
            ? { location: uploadId }
            : await this.findUploadOfFile(fileUrl)
        if (!upload) {
            return null
        }
        try {
            // Fetched and kept again if it was removed to save space
            const content = await this.local.ensure(upload.location)
            if (content) {
                return content.size <= MAX_PDF_DATA_URL_BYTES
                    ? await blobToDataUrl(content)
                    : await this.keepInCache(upload.location, content)
            }
        } catch (err) {
            console.warn('Could not access uploaded PDF', err)
        }
        return this.local.accessUrl(upload.location)
    }

    private async keepInCache(uploadId: string, content: Blob) {
        const cache = await caches.open(STORED_PDF_CACHE)
        const now = this.deps.getNow()
        // Left by a tab which closed before reading its file
        for (const request of await cache.keys()) {
            const savedAt = Number(new URL(request.url).pathname.split('/')[1])
            if (!(now - savedAt < 60 * 1000)) {
                await cache.delete(request)
            }
        }
        // Only a key, in the form of a web address. One for each request, as
        // the tab which reads it then deletes it
        const url = `https://stored-pdf.invalid/${now}/${uploadId}/${Math.random()}`
        await cache.put(url, new Response(content))
        return url
    }

    private async findUploadOfFile(fileUrl: string) {
        const candidates = [
            ...((await this.deps.pageStorage.findLocatorsByLocation(
                normalizeUrl(fileUrl),
            )) ?? []),
            ...((await this.deps.pageStorage.findLocatorsByLocation(fileUrl)) ??
                []),
        ]
        const normalizedUrls = new Set([
            // A kept PDF's page is also known by its own address
            normalizeUrl(fileUrl),
            ...candidates.map((locator) => locator.normalizedUrl),
        ])
        for (const normalizedUrl of normalizedUrls) {
            const upload = await this.findUploadLocator(normalizedUrl)
            if (upload) {
                return upload
            }
        }
        return null
    }

    private async findUploadLocator(normalizedUrl: string) {
        const locators =
            await this.deps.pageStorage.findLocatorsByNormalizedUrl(
                normalizedUrl,
            )
        return locators.find(isUpload)
    }

    private uploadPdf = async (params: {
        tabId?: number
        identifier: ContentIdentifier
    }) => {
        const locators =
            await this.deps.pageStorage.findLocatorsByNormalizedUrl(
                params.identifier.normalizedUrl,
            )
        const existingStorageLocator = locators.find(isUpload)
        // A PDF on the web is fetched from there; one from disk is taken from
        // the tab which shows it
        const webUrl = findWebLocator(locators)?.originalLocation
        if (
            existingStorageLocator?.status === 'uploaded' ||
            (!webUrl && !params.tabId)
        ) {
            return
        }
        let uploadId = existingStorageLocator?.location
        // One the server would not take is not tried on each save
        if (uploadId && (await this.local.find(uploadId))?.refused) {
            return
        }
        if (!uploadId) {
            uploadId = this.deps.generateUploadId() as string
            await this.deps.pageStorage.storeLocators({
                identifier: params.identifier,
                locators: [
                    {
                        format: ContentLocatorFormat.PDF,
                        location: uploadId,
                        locationScheme: LocationSchemeType.UploadStorage,
                        locationType: ContentLocatorType.Remote,
                        normalizedUrl: params.identifier.normalizedUrl,
                        originalLocation: params.identifier.fullUrl,
                        primary: true,
                        valid: true,
                        status: 'uploading',
                        version: 0,
                        lastVisited: this.deps.getNow(),
                    },
                ],
            })
        }
        const contentScriptRPC = webUrl
            ? null
            : runInTab<InPDFPageUIContentScriptRemoteInterface>(params.tabId)
        await contentScriptRPC?.setPdfUploadState(true)
        try {
            const content = webUrl
                ? await this.fetchPdf(webUrl)
                : await this.readPdfFromTab(contentScriptRPC)
            const capturedAt = this.deps.getNow()
            await this.local.store(uploadId, content, capturedAt)
            await this.local.send(uploadId, content, capturedAt)
            await this.local.setUploadStatus(
                params.identifier.normalizedUrl,
                'uploaded',
            )
        } finally {
            await contentScriptRPC?.setPdfUploadState(false)
        }
    }

    private async fetchPdf(url: string) {
        // With cookies, as some files need the sign-in the user has there
        const response = await this.deps.fetch(url, { credentials: 'include' })
        const content = response.ok ? await response.blob() : null
        // A sign-in or error page must not be kept in place of the file
        if ((await content?.slice(0, 5).text()) !== '%PDF-') {
            throw new Error(`Did not get a PDF from ${url}`)
        }
        return content
    }

    private async readPdfFromTab(
        contentScript: InPDFPageUIContentScriptRemoteInterface,
    ) {
        const { objectUrl } = await contentScript.getObjectUrlForPdf()
        const response = await this.deps.fetch(objectUrl)
        const content = await response.blob()
        if (this.deps.manifestVersion === '2') {
            URL.revokeObjectURL(objectUrl)
        }
        return content
    }
}
