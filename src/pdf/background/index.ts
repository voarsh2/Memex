import type {
    PdfUploadServiceInterface,
    RequestPdfSuccessResult,
} from '@worldbrain/memex-common/ts/pdf/uploads/types'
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
import type { InPDFPageUIContentScriptRemoteInterface } from 'src/in-page-ui/content_script/types'
import type { ContentIdentifier } from 'src/search'
import { CLOUDFLARE_WORKER_URLS } from '@worldbrain/memex-common/ts/content-sharing/storage/constants'
import { RETRIEVE_PDF_ROUTE } from '@worldbrain/memex-common/ts/pdf/uploads/constants'

export class PDFBackground {
    static OPEN_PDF_VIEWER_ONE_TIME_KEY =
        '@PDFViewer-should_use_viewer_next_open'

    remoteFunctions: PDFRemoteInterface
    private uploading = new Set<string>()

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
            fetch: typeof fetch
            getNow: () => number
        },
    ) {
        this.remoteFunctions = {
            getTempPdfAccessUrl: this.getTempPdfAccessUrl,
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

    private getTempPdfAccessUrl: PDFRemoteInterface['getTempPdfAccessUrl'] =
        async (uploadId) => {
            const result = await this.deps.pdfUploads.getDownloadToken({
                uploadId,
            })

            const workerUrl =
                process.env.NODE_ENV === 'production'
                    ? CLOUDFLARE_WORKER_URLS.production
                    : CLOUDFLARE_WORKER_URLS.staging

            if ('token' in result) {
                return {
                    status: 'available',
                    url:
                        result.url ??
                        `${workerUrl}${RETRIEVE_PDF_ROUTE}?token=${result.token}`,
                }
            }

            return { status: 'unavailable', capability: 'pdf-storage' }
        }

    handlePagePut: PagePutHandler = async (event) => {
        if (!event.isPdf) {
            return
        }
        // TODO: Set up PDF auto-upload as a sync setting
        // const isAutoUploadEnabled = await this.deps.syncSettings.pdfIntegration.get(
        //     'shouldAutoUpload',
        // )
        const { normalizedUrl } = event.identifier
        if (this.uploading.has(normalizedUrl)) {
            return
        }
        this.uploading.add(normalizedUrl)
        // Not waited for: saving must not depend on the file getting there.
        // One which does not go is tried again when its page is next saved
        this.uploadPdf({
            tabId: event.tabId,
            identifier: event.identifier,
        })
            .catch((err) => console.warn('Could not upload PDF', err))
            .finally(() => this.uploading.delete(normalizedUrl))
    }

    /** A link to the kept file of a PDF whose address no longer works */
    getStoredCopyUrl: PDFRemoteInterface['getStoredCopyUrl'] = async (
        fileUrl,
    ) => {
        const candidates = [
            ...((await this.deps.pageStorage.findLocatorsByLocation(
                normalizeUrl(fileUrl),
            )) ?? []),
            ...((await this.deps.pageStorage.findLocatorsByLocation(fileUrl)) ??
                []),
        ]
        const normalizedUrls = new Set(
            candidates.map((locator) => locator.normalizedUrl),
        )
        let upload
        for (const normalizedUrl of normalizedUrls) {
            upload = await this.findUploadLocator(normalizedUrl)
            if (upload) {
                break
            }
        }
        if (upload?.status !== 'uploaded') {
            return null
        }
        const access = await this.getTempPdfAccessUrl(upload.location)
        return access.status === 'available' ? access.url : null
    }

    private async findUploadLocator(normalizedUrl: string) {
        const locators =
            await this.deps.pageStorage.findLocatorsByNormalizedUrl(
                normalizedUrl,
            )
        return locators.find(
            (loc) => loc.locationScheme === LocationSchemeType.UploadStorage,
        )
    }

    private uploadPdf = async (params: {
        tabId?: number
        identifier: ContentIdentifier
    }) => {
        const locators =
            await this.deps.pageStorage.findLocatorsByNormalizedUrl(
                params.identifier.normalizedUrl,
            )
        const existingStorageLocator = locators.find(
            (loc) => loc.locationScheme === LocationSchemeType.UploadStorage,
        )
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
            if (process.env.NODE_ENV !== 'test') {
                const tokenResult = await this.deps.pdfUploads.getUploadToken({
                    uploadId,
                })
                if (tokenResult.error) {
                    throw new Error(
                        `Got error while trying to get PDF upload token: ${tokenResult.error}`,
                    )
                }
                const { token } = tokenResult as RequestPdfSuccessResult
                const content = webUrl
                    ? await this.fetchPdf(webUrl)
                    : await this.readPdfFromTab(contentScriptRPC)
                await this.deps.pdfUploads.uploadPdfContent({ token, content })
            }

            await this.deps.pageStorage.updateLocatorStatus({
                locationScheme: LocationSchemeType.UploadStorage,
                normalizedUrl: params.identifier.normalizedUrl,
                status: 'uploaded',
            })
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
