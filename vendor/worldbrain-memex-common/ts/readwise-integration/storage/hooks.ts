import type fetch from 'node-fetch'
import type StorageManager from '@worldbrain/storex/ts'
import type { StorageHooks } from '../../storage/hooks/types'
import type { ReadwiseHighlight, ReadwiseAPI } from '../api/types'
import { HTTPReadwiseAPI } from '../api'
import {
    DownloadStorageDependencies,
    createDownloadStorageUtils,
} from '../../personal-cloud/backend/translation-layer/storage-utils'
import { initSqlUsage } from '../../personal-cloud/backend/translation-layer/utils'
import type {
    PersonalReadwiseAction as RawPersonalReadwiseAction,
    PersonalAnnotation,
    PersonalTagConnection,
    PersonalTag,
    PersonalAnnotationSelector,
    PersonalMemexSetting,
    PersonalAnnotationListEntry,
    PersonalList,
} from '../../web-interface/types/storex-generated/personal-cloud'
import { cloudDataToReadwiseHighlight } from '../utils'
import { SYNCED_SETTING_KEYS } from '../../synced-settings/constants'
import type { AutoPk } from '../../storage/types'
import { FunctionsConfigGetter } from '../../firebase-backend/types'

type PersonalReadwiseAction = RawPersonalReadwiseAction & {
    id: AutoPk
    user: AutoPk
    personalAnnotation: AutoPk
}

class ReadwiseActionProcessor {
    private readwiseAPI: ReadwiseAPI

    constructor(
        private options: {
            storageManager: StorageManager
            getSqlStorageMananager?: () => Promise<StorageManager>
            userId: AutoPk
            fetch: typeof fetch
            getConfig: FunctionsConfigGetter
        },
    ) {
        this.readwiseAPI = new HTTPReadwiseAPI({ fetch: options.fetch })
    }

    private captureError = (error: Error) => {
        // TODO: Some kind of error tracking
        throw error
    }

    private async getAPIKey(): Promise<string | null> {
        const settingsRecord = (await this.options.storageManager
            .collection('personalMemexSetting')
            .findOneObject({
                name: SYNCED_SETTING_KEYS.ReadwiseAPIKey,
                user: this.options.userId,
            })) as PersonalMemexSetting | null

        return typeof settingsRecord?.value === 'string'
            ? settingsRecord.value
            : null
    }
    private async getOnlyHighlightSetting(): Promise<boolean | null> {
        const settingsRecord = (await this.options.storageManager
            .collection('personalMemexSetting')
            .findOneObject({
                name: SYNCED_SETTING_KEYS.ReadwiseOnlyHighlights,
                user: this.options.userId,
            })) as PersonalMemexSetting | null

        return typeof settingsRecord?.value === 'boolean'
            ? settingsRecord.value
            : null
    }

    private async readwiseActionToHighlight(
        readwiseAction: PersonalReadwiseAction,
    ): Promise<ReadwiseHighlight | null> {
        const onlyHighlightsSetting = await this.getOnlyHighlightSetting()
        const storageUtilsDeps: DownloadStorageDependencies = {
            storageManager: this.options.storageManager,
            getSqlStorageMananager: this.options.getSqlStorageMananager,
            userId: this.options.userId,
        }
        await initSqlUsage(storageUtilsDeps)
        const storageUtils = await createDownloadStorageUtils(storageUtilsDeps)

        const annotation = await storageUtils.findOne<
            PersonalAnnotation & {
                id: AutoPk
                personalContentMetadata: AutoPk
            }
        >('personalAnnotation', { id: readwiseAction.personalAnnotation })

        if (!annotation) {
            throw new Error(
                `Readwise Sync: Cannot find personalAnnotation associated with readwiseAction: ${readwiseAction.id}`,
            )
        }

        if (
            (annotation.body == null || annotation.body?.length === 0) &&
            onlyHighlightsSetting
        ) {
            return null
        }

        const selector = await storageUtils.findOne<PersonalAnnotationSelector>(
            'personalAnnotationSelector',
            { personalAnnotation: annotation.id },
        )
        const { metadata, locator } =
            await storageUtils.findBaseLocatorByMetadata(
                annotation.personalContentMetadata,
            )
        if (!metadata || !locator) {
            throw new Error(
                `Readwise Sync: Cannot find base locator+metadata associated with readwiseAction: ${readwiseAction.id}`,
            )
        }

        const tagConnections = await storageUtils.findMany<
            PersonalTagConnection & { personalTag: AutoPk }
        >('personalTagConnection', {
            collection: 'personalAnnotation',
            objectId: annotation.id,
        })
        const tags = tagConnections.length
            ? await storageUtils.findMany<PersonalTag>('personalTag', {
                  id: { $in: tagConnections.map((conn) => conn.personalTag) },
              })
            : []

        const listEntries = await storageUtils.findMany<
            PersonalAnnotationListEntry & { personalList: AutoPk }
        >('personalAnnotationListEntry', {
            personalAnnotation: annotation.id,
        })
        const lists = listEntries?.length
            ? await storageUtils.findMany<PersonalList>('personalList', {
                  id: { $in: listEntries.map((entry) => entry.personalList) },
              })
            : []

        await this.options.storageManager.backend.operation(
            'deleteObjects',
            'personalReadwiseAction',
            {
                id: readwiseAction.id,
                user: readwiseAction.user,
            },
        )

        return cloudDataToReadwiseHighlight(
            {
                annotation,
                selector,
                metadata,
                locator,
                lists,
                tags,
            },
            this.options.getConfig().deployment?.environment ?? 'production',
        )
    }

    async processReadwiseAction(action: PersonalReadwiseAction): Promise<void> {
        const readwiseAPIKey = await this.getAPIKey()
        if (readwiseAPIKey == null) {
            return
        }

        try {
            const highlight = await this.readwiseActionToHighlight(action)
            if (highlight != null) {
                const response = await this.readwiseAPI.postHighlights(
                    readwiseAPIKey,
                    [highlight],
                )

                if (!response.success) {
                    console.error(
                        `Failed to post highlights: ${response.error}`,
                    )
                    // Handle the error appropriately, e.g., retry the operation, log the error, etc.
                } else {
                    // console.log(
                    //     `postHighlights successful: ${response.success}`,
                    // )
                }
            }
        } catch (error) {
            this.captureError(error)
        }
    }
}

export const READWISE_INTEGRATION_HOOKS: StorageHooks = {
    processPersonalReadwiseAction: {
        collection: 'personalReadwiseAction',
        operation: 'create',
        numberOfGroups: 1,
        userField: 'user',
        function: async (context) => {
            if (!context.userReference) {
                return
            }
            const readwiseAction =
                await context.getObject<PersonalReadwiseAction>()
            const actionProcessor = new ReadwiseActionProcessor({
                fetch: context.fetch,
                userId: context.userReference.id,
                storageManager: context.storageManager,
                getSqlStorageMananager: context.getSqlStorageMananager,
                getConfig: context.getConfig,
            })

            await actionProcessor.processReadwiseAction(readwiseAction)
        },
    },
}
