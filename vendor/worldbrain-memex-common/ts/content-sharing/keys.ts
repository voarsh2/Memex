import type StorageManager from '@worldbrain/storex/ts'
import fromPairs from 'lodash/fromPairs'
import { SharedListReference, SharedListRoleID } from './types'
import type { UserReference } from '../web-interface/types/users'
import type { IdField } from '../storage/types'
import type {
    PersonalContentMetadata,
    PersonalList,
    PersonalListTree,
} from '../web-interface/types/storex-generated/personal-cloud'
import type {
    FunctionsBackendServices,
    FunctionsBackendStorageModules,
} from '../firebase-backend/types'
import { createPersonalCloudStorageUtils } from './storage/utils'
import type { SharedCollectionType } from './storage/types'
import {
    ContentLocatorFormat,
    ContentLocatorType,
    LocationSchemeType,
} from '../personal-cloud/storage/types'
import { ROOT_NODE_PARENT_ID } from './tree-utils'
import { MAX_KEY } from '../utils/item-ordering'

export async function processListKey(params: {
    storageManager: StorageManager
    storageModules: Pick<
        FunctionsBackendStorageModules,
        'activityFollows' | 'contentSharing' | 'users'
    >
    services: Partial<Pick<FunctionsBackendServices, 'pushMessaging'>>
    getSqlStorageMananager?: () => Promise<StorageManager>
    keyString: string
    listType?: SharedCollectionType
    listReference: SharedListReference
    userReference: UserReference
    __testPersonalListLocalId?: number
    __testPersonalListTreeLocalId?: number
    allowOwnKeyProcessing?: boolean
}) {
    const { storageModules } = params
    const key = await storageModules.contentSharing.getListKey(params)
    if (!key) {
        return false
    }
    const now = Date.now()
    if (key.expiresWhen && key.expiresWhen < now) {
        return false
    }

    const list = await storageModules.contentSharing.getListByReference(
        params.listReference,
    )
    if (!list) {
        return false
    }

    const processingOwnKey = list.creator.id === params.userReference.id
    if (!params.allowOwnKeyProcessing && processingOwnKey) {
        return true
    }

    // Create role for list owner (if needed) - owners haven't had roles on non page-link lists, thus putting it in list join logic to give them a chance to get a role
    if (!processingOwnKey) {
        const existingRole = await storageModules.contentSharing.getListRole({
            listReference: params.listReference,
            userReference: list.creator,
        })
        if (!existingRole) {
            await storageModules.contentSharing.createListRole({
                listReference: params.listReference,
                userReference: list.creator,
                roleID: SharedListRoleID.Owner,
            })
        }
    }

    // Create role for list joiner
    const roleID = params.allowOwnKeyProcessing
        ? SharedListRoleID.Owner
        : key.roleID
    const existingRole = await storageModules.contentSharing.getListRole(params)
    if (!existingRole) {
        await storageModules.contentSharing.createListRole({
            ...params,
            roleID,
        })
    } else if (existingRole.roleID < key.roleID) {
        await storageModules.contentSharing.updateListRole({
            ...params,
            roleID,
        })
    } else {
        return true
    }
    await storageModules.activityFollows.storeFollow({
        collection: 'sharedList',
        objectId: params.listReference.id as string,
        userReference: params.userReference,
    })
    await storageModules.activityFollows.storeFollow({
        collection: 'sharedList',
        objectId: params.listReference.id as string,
        userReference: list.creator,
    })

    const deleteSingleUseKey = async () => {
        if (key.singleUse) {
            await storageModules.contentSharing.deleteListKey({
                listReference: params.listReference,
                keyString: params.keyString,
            })
        }
    }

    // Exit early, before creation of personal* cloud data if own key processing (should be created via sync upload)
    if (processingOwnKey) {
        await deleteSingleUseKey()
        return true
    }

    const listTree = await storageModules.contentSharing.getListTree({
        listReference: params.listReference,
    })

    const storageUtils = await createPersonalCloudStorageUtils({
        userId: params.userReference.id,
        storageManager: params.storageManager,
        getSqlStorageMananager: params.getSqlStorageMananager,
    })

    // TODO: Also join all descendent lists here+create needed personalListTrees
    const storedPersonalList = await storageUtils.create<
        PersonalList & IdField
    >('personalList', {
        localId:
            params.__testPersonalListLocalId ??
            existingRole?.createdWhen ??
            now,
        name: list.title,
        isDeletable: true,
        isNestable: true,
        type: params.listType ?? null,
    })
    await storageUtils.create<PersonalListTree & IdField>('personalListTree', {
        localId:
            params.__testPersonalListTreeLocalId ??
            existingRole?.createdWhen ??
            now,
        localListId: storedPersonalList.localId,
        personalList: storedPersonalList.id,
        parentListId: ROOT_NODE_PARENT_ID,
        localParentListId: ROOT_NODE_PARENT_ID,
        order: listTree?.order ?? MAX_KEY,
        localLinkTarget: null,
        linkTarget: null,
        localPath: null,
        path: null,
    })

    await storageUtils.create('personalListShare', {
        personalList: storedPersonalList.id,
        remoteId: params.listReference.id.toString(),
        private: list.private ?? false,
    })

    const sharedUploadLocators =
        await storageModules.contentSharing.getSharedUploadListLocators(
            params.listReference,
        )
    if (sharedUploadLocators.length > 0) {
        const normalizedUrls = [
            ...new Set(
                sharedUploadLocators.map((locator) => locator.normalizedUrl),
            ),
        ]
        const sharedPageInfos =
            await storageModules.contentSharing.getPageInfosByCreatorAndUrls({
                normalizedUrls,
                // Just using one of the users from the locators - assuming all users have sharedPageInfos for all
                creatorReference: {
                    type: 'user-reference',
                    id: sharedUploadLocators[0].creator,
                },
            })
        const pageInfosByUrl = fromPairs(
            sharedPageInfos.map((data) => [data.pageInfo.normalizedUrl, data]),
        )
        let id = now
        for (const sharedLocator of sharedUploadLocators) {
            const { pageInfo } =
                pageInfosByUrl[sharedLocator.normalizedUrl] ?? {}
            if (!pageInfo) {
                continue
            }
            const metadata = await storageUtils.create<
                PersonalContentMetadata & IdField
            >('personalContentMetadata', {
                canonicalUrl: pageInfo.originalUrl,
                title: pageInfo.fullTitle,
            })
            // Create upload personal+shared locators (and base personal locator)
            await storageModules.contentSharing.createUploadLocator({
                ...sharedLocator,
                uploadId: sharedLocator.location!,
                userReference: params.userReference,
                listReference: sharedLocator.sharedList
                    ? {
                          type: 'shared-list-reference',
                          id: sharedLocator.sharedList,
                      }
                    : undefined,
            })
            await storageUtils.create('personalContentLocator', {
                format: ContentLocatorFormat.PDF,
                location: sharedLocator.normalizedUrl,
                locationType: ContentLocatorType.MemexCloud,
                locationScheme: LocationSchemeType.NormalizedUrlV1,
                originalLocation: sharedLocator.originalUrl,
                personalContentMetadata: metadata.id,
                localId: null,
                primary: true,
                valid: true,
                version: 0,
                lastVisited: 0,
                contentSize: null,
            })
            await storageUtils.create('personalContentLocator', {
                format: ContentLocatorFormat.PDF,
                location: sharedLocator.location,
                locationType: ContentLocatorType.Remote,
                locationScheme: LocationSchemeType.UploadStorage,
                originalLocation: sharedLocator.originalUrl,
                personalContentMetadata: metadata.id,
                localId: id++,
                status: 'uploaded',
                primary: true,
                valid: true,
                version: 0,
                lastVisited: 0,
                contentSize: null,
            })
            await storageUtils.create('personalListEntry', {
                personalContentMetadata: metadata.id,
                personalList: storedPersonalList.id,
            })
        }
    }

    if (storageUtils.userDataWriteCount > 0 && params.services.pushMessaging) {
        await params.services.pushMessaging.sendToUser(params.userReference, {
            type: 'downloadClientUpdates',
        })
    }

    await deleteSingleUseKey()
    return true
}
