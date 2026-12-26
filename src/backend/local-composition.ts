import {
    NullPersonalCloudBackend,
    NullPersonalCloudMediaBackend,
} from '@worldbrain/memex-common/ts/personal-cloud/backend/null'
import { ContentSharingBackend } from '@worldbrain/memex-common/ts/content-sharing/backend'
import type {
    PersonalCloudBackend,
    PersonalCloudMediaBackend,
} from '@worldbrain/memex-common/ts/personal-cloud/backend/types'
import type { PdfUploadTokenService } from '@worldbrain/memex-common/ts/pdf/uploads/types'
import type {
    ContentSharingBackendInterface,
    ContentSharingUserDirectory,
} from '@worldbrain/memex-common/ts/content-sharing/backend/types'
import type { ServerStorage } from 'src/storage/types'
import type { ExtractedPDFData } from '@worldbrain/memex-common/ts/page-indexing/types'
import { normalizeUrl } from '@worldbrain/memex-common/ts/url-utils/normalize'

export interface LocalBackendComposition {
    contentSharingBackend: ContentSharingBackendInterface
    personalCloudBackend: PersonalCloudBackend
    personalCloudMediaBackend: PersonalCloudMediaBackend
    pdfUploadTokenService: PdfUploadTokenService
}

/**
 * Compose the extension's offline profile.
 *
 * This is intentionally a first-party composition rather than a collection of
 * fallback checks in individual modules.  It owns the local implementations
 * used by MV3 and has no Firebase imports.
 */
export function createLocalBackendComposition(options: {
    serverStorage: ServerStorage
    fetch: typeof fetch
    fetchPDFData: (
        fullPageUrl: string,
    ) => Promise<Pick<ExtractedPDFData, 'title' | 'pdfMetadata'>>
    getCurrentUserId: () => Promise<string | number | null>
    captureException: (error: Error) => any
    personalCloudBackend?: PersonalCloudBackend
    personalCloudMediaBackend?: PersonalCloudMediaBackend
}): LocalBackendComposition {
    const userDirectory: ContentSharingUserDirectory = {
        resolveUserEmails: async () => ({}),
    }

    const contentSharingBackend = new ContentSharingBackend({
        fetch: options.fetch,
        fetchPDFData: options.fetchPDFData,
        normalizeUrl,
        storageManager: options.serverStorage.manager,
        storageModules: options.serverStorage.modules,
        getCurrentUserId: options.getCurrentUserId,
        captureException: async (error) => {
            await options.captureException(error)
        },
        getConfig: () => ({
            content_sharing: {},
            deployment: { environment: 'staging' },
        }),
        services: {},
        userDirectory,
    })

    return {
        contentSharingBackend,
        personalCloudBackend:
            options.personalCloudBackend ?? new NullPersonalCloudBackend(),
        personalCloudMediaBackend:
            options.personalCloudMediaBackend ??
            new NullPersonalCloudMediaBackend(),
        pdfUploadTokenService: {
            requestUpload: async () => ({ error: 'unavailable' as const }),
            requestDownload: async () => ({ error: 'unavailable' as const }),
        },
    }
}
