import { makeStorageReference } from '../../storage/references'
import { DataChangeType } from '../../personal-cloud/storage/types'
import type {
    StorageHooks,
    StorageHookContext,
} from '../../storage/hooks/types'
import type { ActivityFollow } from './types'
import type { AutoPk } from '../../storage/types'
import { createUploadStorageUtils } from '../../personal-cloud/backend/translation-layer/storage-utils'
import type { SharedList } from '../../content-sharing/types'

async function triggerFollowedListSyncDownload(
    { storageManager, backendServices, getNow }: StorageHookContext,
    follow: ActivityFollow & { user: AutoPk },
    changeType: DataChangeType,
    listType?: string,
): Promise<void> {
    const storageUtils = await createUploadStorageUtils({
        storageManager: storageManager,
        userId: follow.user,
        deviceId: null,
        getNow,
    })

    if (changeType === DataChangeType.Create) {
        await storageUtils.findOrCreate('personalFollowedList', {
            sharedList: follow.objectId,
            type: listType ?? null,
        })
    } else if (changeType === DataChangeType.Delete) {
        const existing = await storageUtils.findOne('personalFollowedList', {
            sharedList: follow.objectId,
        })
        await storageUtils.deleteById('personalFollowedList', existing.id, {
            sharedList: follow.objectId,
        })
    }

    await backendServices?.pushMessaging.sendToUser(
        {
            type: 'user-reference',
            id: follow.user,
        },
        {
            type: 'downloadClientUpdates',
        },
    )
}

export const ACTIVITIY_FOLLOWS_HOOKS: StorageHooks = {
    processNewActivityFollow: {
        collection: 'activityFollow',
        operation: 'create',
        numberOfGroups: 0,
        userField: 'user',
        function: async (context) => {
            const follow: ActivityFollow & {
                user: AutoPk
            } = await context.getObject()
            const entity = makeStorageReference(
                follow.collection,
                follow.objectId,
            )
            await context.services.activityStreams.followEntity({
                entityType: follow.collection,
                entity,
                feeds: { home: true },
            } as any)

            if (follow.collection === 'sharedList') {
                const sharedList: SharedList = await context.storageManager
                    .collection('sharedList')
                    .findOneObject({
                        id: follow.objectId,
                    })
                await triggerFollowedListSyncDownload(
                    context,
                    follow,
                    DataChangeType.Create,
                    sharedList.type,
                )
            }
        },
    },
    processDeletedActivityFollow: {
        collection: 'activityFollow',
        operation: 'delete',
        numberOfGroups: 0,
        userField: 'user',
        function: async (context) => {
            const follow: ActivityFollow & {
                user: AutoPk
            } = await context.getObject()
            const entity = makeStorageReference(
                follow.collection,
                follow.objectId,
            )
            await context.services.activityStreams.unfollowEntity({
                entityType: follow.collection,
                entity,
                feeds: { home: true },
            } as any)

            if (follow.collection === 'sharedList') {
                await triggerFollowedListSyncDownload(
                    context,
                    follow,
                    DataChangeType.Delete,
                )
            }
        },
    },
}
