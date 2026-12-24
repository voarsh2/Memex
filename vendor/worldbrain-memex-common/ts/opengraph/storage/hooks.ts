import { JSDOM } from 'jsdom'
import type fetch from 'node-fetch'
import type StorageManager from '@worldbrain/storex/ts'
import { transformPageHTML } from 'src/page-analysis/transform-page-html'
import {
    UploadStorageUtils,
    createUploadStorageUtils,
} from '../../personal-cloud/backend/translation-layer/storage-utils'
import type {
    PersonalDataFetchAction as RawPersonalDataFetchAction,
    PersonalTwitterAction as RawPersonalTwitterAction,
} from '../../web-interface/types/storex-generated/personal-cloud'
import type { AutoPk } from '../../storage/types'
import type {
    StorageHookContext,
    StorageHooks,
} from '../../storage/hooks/types'
import type { ExceptionCapturer } from '../../firebase-backend/types'
import { fetchTitleFromOpenGraphData, fetchTitleFromTwitterAPI } from '../utils'
import {
    OG_FULLRENDER_DOMAINS,
    TITLE_FETCH_ACTION_COLLECTION_NAME,
} from '../constants'
import { fetchPageData } from '../../page-indexing/fetch-page-data'
import {
    PersonalCloudMediaBackend,
    PersonalCloudMediaContentType,
} from '../../personal-cloud/backend/types'
import { buildMediaStoragePath } from '../../personal-cloud/backend/utils'

export type TitleFetchAction = RawPersonalTwitterAction & {
    id: AutoPk
    user: AutoPk
    personalContentMetadata: AutoPk
}

export type TextFetchAction = RawPersonalDataFetchAction & {
    id: AutoPk
    user: AutoPk
    personalContentMetadata: AutoPk
}

export class DataFetchActionProcessor {
    constructor(
        private options: {
            fetch: typeof fetch
            captureException: ExceptionCapturer
            openGraphIOAppId: string
            storageManager: StorageManager
            storageUtils: UploadStorageUtils
            personalCloudMediaBackend: PersonalCloudMediaBackend
            environment?: 'staging' | 'production'
        },
    ) {}

    private async lookupPageUrlForContentMetadata(
        contentMetadataId: AutoPk,
    ): Promise<{
        fullPageUrl: string
        normalizedPageUrl: string
    } | null> {
        try {
            const { locator } =
                await this.options.storageUtils.findBaseLocatorByMetadata(
                    contentMetadataId,
                )
            if (!locator) {
                return null
            }

            return {
                normalizedPageUrl: locator.location,
                fullPageUrl: locator.originalLocation,
            }
        } catch (err) {
            return null
        }
    }

    async processTitleFetchAction(action: TitleFetchAction): Promise<void> {
        const exceptionExtra = {
            user: { id: action.user },
            extra: { titleFetchAction: action },
        }
        try {
            await this.options.storageManager.backend.operation(
                'deleteObjects',
                TITLE_FETCH_ACTION_COLLECTION_NAME,
                {
                    id: action.id,
                    user: action.user,
                },
            )

            const pageUrls = await this.lookupPageUrlForContentMetadata(
                action.personalContentMetadata,
            )
            if (!pageUrls) {
                await this.options.captureException(
                    new Error('Could not get page URL for action'),
                    exceptionExtra,
                )
                return
            }

            let title: string

            if (
                pageUrls.fullPageUrl.includes('twitter.com') ||
                pageUrls.fullPageUrl.includes('://x.com')
            ) {
                title = await fetchTitleFromTwitterAPI(
                    pageUrls.fullPageUrl,
                    this.options.environment,
                    this.options.fetch,
                )
            } else {
                const url = new URL(pageUrls.fullPageUrl)
                const hostname = url.hostname

                title = await fetchTitleFromOpenGraphData({
                    originalPageUrl: pageUrls.fullPageUrl,
                    fetch: this.options.fetch,
                    appId: this.options.openGraphIOAppId,
                    fullRender: OG_FULLRENDER_DOMAINS.some(
                        (domain) => hostname === domain,
                    ),
                })
            }

            await this.options.storageUtils.updateById(
                'personalContentMetadata',
                action.personalContentMetadata,
                { title },
            )
        } catch (error) {
            await this.options.captureException(error, exceptionExtra)
        }
    }

    async processTextFetchAction(action: TextFetchAction): Promise<void> {
        const exceptionExtra = {
            user: { id: action.user },
            extra: { textFetchAction: action },
        }
        try {
            await this.options.storageManager.backend.operation(
                'deleteObjects',
                'personalPageTextFetchAction',
                {
                    id: action.id,
                    user: action.user,
                },
            )

            const pageUrls = await this.lookupPageUrlForContentMetadata(
                action.personalContentMetadata,
            )
            if (!pageUrls) {
                await this.options.captureException(
                    new Error('Could not get page URL for action'),
                    exceptionExtra,
                )
                return
            }

            const { htmlBody } = await fetchPageData({
                transformPageHTML,
                url: pageUrls.fullPageUrl,
                fetch: this.options.fetch,
                domParser: (html) => new JSDOM(html).window.document,
                opts: {
                    includeFavIcon: false,
                    includePageContent: false,
                },
            }).run()

            await this.options.personalCloudMediaBackend.uploadToMedia({
                deviceId: null,
                userId: action.user,
                mediaObject: htmlBody,
                contentType: PersonalCloudMediaContentType.HTML,
                mediaPath: buildMediaStoragePath({
                    subDir: 'docContent',
                    userId: action.user,
                    fileName: action.personalContentMetadata.toString(),
                }),
                changeInfo: {
                    type: 'htmlBody',
                    normalizedUrl: pageUrls.normalizedPageUrl,
                },
            })
        } catch (error) {
            await this.options.captureException(error, exceptionExtra)
        }
    }
}

const initDataFetchActionProcessor =
    (
        performProcessing: (
            context: StorageHookContext,
            processor: DataFetchActionProcessor,
        ) => Promise<void>,
    ) =>
    async (context: StorageHookContext): Promise<void> => {
        if (!context.userReference) {
            return
        }

        const storageUtils = await createUploadStorageUtils({
            storageManager: context.storageManager,
            userId: context.userReference.id,
            getNow: context.getNow,
            deviceId: null,
        })

        const processor = new DataFetchActionProcessor({
            ...context,
            storageUtils,
            openGraphIOAppId:
                context.getConfig().content_sharing?.opengraph_app_id,
            environment: context.getConfig().deployment?.environment,
        })

        await performProcessing(context, processor)

        if (storageUtils.userDataWriteCount > 0) {
            await context.backendServices?.pushMessaging.sendToUser(
                context.userReference,
                { type: 'downloadClientUpdates' },
            )
        }
    }

export const DATA_FETCH_HOOKS: StorageHooks = {
    processTitleFetchAction: {
        collection: TITLE_FETCH_ACTION_COLLECTION_NAME,
        operation: 'create',
        numberOfGroups: 1,
        userField: 'user',
        function: initDataFetchActionProcessor(async (context, processor) => {
            const titleFetchAction = await context.getObject<TitleFetchAction>()
            await processor.processTitleFetchAction(titleFetchAction)
        }),
    },
    processPageTextFetchAction: {
        collection: 'personalPageTextFetchAction',
        operation: 'create',
        numberOfGroups: 1,
        userField: 'user',
        function: initDataFetchActionProcessor(async (context, processor) => {
            const textFetchAction = await context.getObject<TextFetchAction>()
            await processor.processTextFetchAction(textFetchAction)
        }),
    },
}
