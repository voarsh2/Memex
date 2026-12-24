import { captureException } from '../../../firebase-backend/sentry'
import type {
    PersonalCloudUpdatePushBatch,
    TranslationLayerDependencies,
    DownloadClientUpdatesReturnType,
    PersonalCloudClientInstruction,
    UploadClientUpdatesResult,
    UploadTranslationLayerDependencies,
    DownloadTranslationLayerDependencies,
} from '../types'
import type { PersonalMemexSetting } from '../../../web-interface/types/storex-generated/personal-cloud'
import { uploadClientUpdateV24 } from './v24/upload'
import { countClientUpdatesV24, downloadClientUpdatesV24 } from './v24/download'
import { createUploadStorageUtils } from './storage-utils'
import { SYNCED_SETTING_KEYS } from '../../../synced-settings/constants'
import { initSqlUsage } from './utils'
import type { FunctionsConfigGetter } from '../../../firebase-backend/types'

async function maybeTriggerReadwiseIntegration(
    params: TranslationLayerDependencies & {
        annotationIds: Set<string | number>
        deviceId: string | number
    },
): Promise<void> {
    const storageUtils = await createUploadStorageUtils(params)
    const settingsRecord = await storageUtils.findOne<PersonalMemexSetting>(
        'personalMemexSetting',
        {
            name: SYNCED_SETTING_KEYS.ReadwiseAPIKey,
        },
    )

    if (!(typeof settingsRecord?.value === 'string')) {
        return // No readwise API key exists, so don't create readwise actions
    }

    for (const personalAnnotation of [...params.annotationIds]) {
        await storageUtils.findOrCreate(
            'personalReadwiseAction',
            { personalAnnotation },
            {},
            { skipDataChange: true },
        )
    }
}

export async function uploadClientUpdates(
    params: UploadTranslationLayerDependencies & {
        updates: PersonalCloudUpdatePushBatch
        getConfig: FunctionsConfigGetter
        disableFailsafes?: boolean
    },
): Promise<UploadClientUpdatesResult> {
    const clientInstructions: PersonalCloudClientInstruction[] = []
    const readwiseAnnotationIds = new Set<string | number>()
    if (!params.deviceId) {
        params.deviceId = params.updates[0]?.deviceId
    }
    await initSqlUsage(params)
    let clientsShouldSync = false

    const skipIfError = async (
        errorData: { [k: string]: any },
        f: () => Promise<void>,
    ) => {
        try {
            await f()
        } catch (err) {
            if (params.disableFailsafes) {
                throw err
            }

            await captureException(err, {
                user: params.userId && { id: params.userId },
                extra: errorData,
            })
        }
    }

    for (const update of params.updates) {
        const errorData = {
            createdByDevice: update.deviceId ?? null,
            update,
        }
        await skipIfError(errorData, async () => {
            if (typeof update.schemaVersion === 'string') {
                update.schemaVersion = new Date(update.schemaVersion)
            }
            const result = await uploadClientUpdateV24({
                ...params,
                update,
            })
            clientInstructions.push(...result.clientInstructions)
            result.annotationIdsForReadwise.forEach((id) =>
                readwiseAnnotationIds.add(id),
            )
            clientsShouldSync = result.userDataWriteCount > 0
        })
    }

    await skipIfError({}, async () => {
        // TODO: Confirm deviceId is always the same for all updates in batch
        const deviceId = params.updates[0]?.deviceId
        if (deviceId) {
            await maybeTriggerReadwiseIntegration({
                ...params,
                deviceId,
                annotationIds: readwiseAnnotationIds,
            })
        }
    })

    if (clientsShouldSync && params.services.pushMessaging != null) {
        await params.services.pushMessaging.sendToUser(
            { id: params.userId, type: 'user-reference' },
            { type: 'downloadClientUpdates' },
        )
    }

    return { clientInstructions }
}

export async function downloadClientUpdates(
    params: DownloadTranslationLayerDependencies,
): Promise<DownloadClientUpdatesReturnType> {
    if (typeof params.clientSchemaVersion === 'string') {
        params.clientSchemaVersion = new Date(params.clientSchemaVersion)
    }
    await initSqlUsage(params)
    return downloadClientUpdatesV24(params)
}

export async function countPendingClientUpdates(
    params: DownloadTranslationLayerDependencies,
): Promise<number> {
    if (typeof params.clientSchemaVersion === 'string') {
        params.clientSchemaVersion = new Date(params.clientSchemaVersion)
    }
    await initSqlUsage(params)
    return countClientUpdatesV24(params)
}
