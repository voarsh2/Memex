import { StorageOperationDefinitions } from '@worldbrain/storex-pattern-modules/ts'
import { PAGE_LIST_ENTRY_ORDER, ANNOTATION_LIST_ENTRY_ORDER } from './constants'

export const CONTENT_SHARING_OPERATIONS: StorageOperationDefinitions = {
    createSharedList: {
        operation: 'createObject',
        collection: 'sharedList',
    },
    createSharedListTree: {
        operation: 'createObject',
        collection: 'sharedListTree',
    },
    createSharedListDeleteAction: {
        operation: 'createObject',
        collection: 'sharedListDeleteAction',
    },
    createSharedListCreatorInfo: {
        operation: 'createObject',
        collection: 'sharedListCreatorInfo',
    },
    createListEmailInvite: {
        operation: 'createObject',
        collection: 'sharedListEmailInvite',
    },
    createListEntries: {
        operation: 'executeBatch',
        args: ['$batch'],
    },
    findListByID: {
        operation: 'findObject',
        collection: 'sharedList',
        args: { id: '$id:pk' },
    },
    findListsByIDs: {
        operation: 'findObjects',
        collection: 'sharedList',
        args: {
            id: { $in: '$ids:pk[]' },
        },
    },
    findListsByCreator: {
        operation: 'findObjects',
        collection: 'sharedList',
        args: {
            creator: '$creatorId:pk',
        },
    },
    findListEntriesByList: {
        operation: 'findObjects',
        collection: 'sharedListEntry',
        args: [
            { sharedList: '$sharedListID:pk' },
            { order: [['updatedWhen', PAGE_LIST_ENTRY_ORDER]] },
        ],
    },
    findListEntriesByListPaginated: {
        operation: 'findObjects',
        collection: 'sharedListEntry',
        args: [
            {
                sharedList: '$sharedListID:pk',
                updatedWhen: { $lt: '$from:timestamp' },
            },
            {
                order: [['updatedWhen', PAGE_LIST_ENTRY_ORDER]],
                limit: '$limit:number',
            },
        ],
    },
    findListEntriesByListAfterTime: {
        operation: 'findObjects',
        collection: 'sharedListEntry',
        args: [
            {
                sharedList: '$sharedListID:pk',
                updatedWhen: { $gt: '$from:number' },
            },
            { order: [['updatedWhen', PAGE_LIST_ENTRY_ORDER]] },
        ],
    },
    findListEntryByListAndId: {
        operation: 'findObject',
        collection: 'sharedListEntry',
        args: [{ sharedList: '$sharedList:pk', id: '$id:pk' }],
    },
    findListEntryByUrl: {
        operation: 'findObject',
        collection: 'sharedListEntry',
        args: {
            sharedList: '$sharedList:pk',
            normalizedUrl: '$normalizedUrl:string',
        },
    },
    findListEntriesByUrl: {
        operation: 'findObjects',
        collection: 'sharedListEntry',
        args: {
            sharedList: '$sharedList:pk',
            normalizedUrl: '$normalizedUrl:string',
        },
    },
    findListEntriesByUrls: {
        operation: 'findObjects',
        collection: 'sharedListEntry',
        args: {
            sharedList: '$sharedList:pk',
            normalizedUrl: { $in: '$normalizedUrls:string' },
        },
    },
    findListEntryById: {
        operation: 'findObject',
        collection: 'sharedListEntry',
        args: {
            id: '$id:pk',
        },
    },
    findSingleEntryByUserAndUrl: {
        operation: 'findObject',
        collection: 'sharedListEntry',
        args: [
            {
                creator: '$creator:pk',
                normalizedUrl: '$normalizedUrl:string',
            },
            { limit: 1 },
        ],
    },
    findAllEntriesByUserAndUrl: {
        operation: 'findObjects',
        collection: 'sharedListEntry',
        args: {
            creator: '$creator:pk',
            normalizedUrl: '$normalizedUrl:string',
        },
    },
    updateListEntryTimestamp: {
        operation: 'updateObject',
        collection: 'sharedListEntry',
        args: [{ id: '$id:pk' }, { updatedWhen: '$updatedWhen:number' }],
    },
    updateListEntryTitle: {
        operation: 'updateObject',
        collection: 'sharedListEntry',
        args: [{ id: '$id:pk' }, { entryTitle: '$entryTitle:string' }],
    },
    deleteListEntriesByIds: {
        operation: 'deleteObjects',
        collection: 'sharedListEntry',
        args: { id: { $in: '$ids:array:pk' } },
    },
    updateListDescription: {
        operation: 'updateObjects',
        collection: 'sharedList',
        args: [{ id: '$id' }, { description: '$newDescription' }],
    },
    updateListTitle: {
        operation: 'updateObjects',
        collection: 'sharedList',
        args: [{ id: '$id' }, { title: '$newTitle' }],
    },
    updateListPrivacy: {
        operation: 'updateObjects',
        collection: 'sharedList',
        args: [{ id: '$id' }, { private: '$isPrivateList:boolean' }],
    },
    findListEmailInvite: {
        operation: 'findObject',
        collection: 'sharedListEmailInvite',
        args: { id: '$id' },
    },
    findListEmailInviteByKey: {
        operation: 'findObject',
        collection: 'sharedListEmailInvite',
        args: { sharedListKey: '$key:fk' },
    },
    findListEmailInvitesByList: {
        operation: 'findObjects',
        collection: 'sharedListEmailInvite',
        args: { sharedList: '$listId' },
    },
    findListEmailInvitesByEmail: {
        operation: 'findObjects',
        collection: 'sharedListEmailInvite',
        args: { sharedList: '$sharedList:fk', email: '$email:string' },
    },
    updateListEmailInviteAcceptance: {
        operation: 'updateObjects',
        collection: 'sharedListEmailInvite',
        args: [
            { id: '$id' },
            { acceptedWhen: '$acceptedWhen:number', user: '$user:fk' },
        ],
    },
    createPageInfo: {
        operation: 'createObject',
        collection: 'sharedPageInfo',
    },
    findPageInfoById: {
        operation: 'findObject',
        collection: 'sharedPageInfo',
        args: {
            id: '$id:pk',
        },
    },
    findPageInfoByCreatorAndUrl: {
        operation: 'findObject',
        collection: 'sharedPageInfo',
        args: {
            normalizedUrl: '$normalizedUrl:string',
            creator: '$creator:pk',
        },
    },
    findPageInfosByCreatorAndUrls: {
        operation: 'findObjects',
        collection: 'sharedPageInfo',
        args: {
            normalizedUrl: { $in: '$normalizedUrls:string[]' },
            creator: '$creator:pk',
        },
    },
    updatePageInfoTitleById: {
        operation: 'updateObjects',
        collection: 'sharedPageInfo',
        args: [
            { id: '$id:pk' },
            {
                fullTitle: '$fullTitle:string',
            },
        ],
    },
    deleteList: {
        operation: 'executeBatch',
        args: [
            [
                {
                    placeholder: 'role',
                    operation: 'deleteObjects',
                    collection: 'sharedListRole',
                    args: { sharedList: '$sharedList:pk' },
                },
                {
                    placeholder: 'roleByUser',
                    operation: 'deleteObjects',
                    collection: 'sharedListRoleByUser',
                    args: {
                        sharedList: '$sharedList:pk',
                        user: { $in: '$users:string' },
                    },
                },
                {
                    operation: 'deleteObjects',
                    collection: 'sharedListEntry',
                    args: { sharedList: '$sharedList:pk' },
                },
                {
                    operation: 'deleteObjects',
                    collection: 'sharedListKey',
                    args: { sharedList: '$sharedList:pk' },
                },
                {
                    operation: 'deleteObjects',
                    collection: 'sharedAnnotationListEntry',
                    args: { sharedList: '$sharedList:pk' },
                },
                {
                    operation: 'deleteObject',
                    collection: 'sharedList',
                    args: { id: '$sharedList:pk' },
                },
            ],
        ],
    },
    deletePageInfoById: {
        operation: 'deleteObject',
        collection: 'sharedPageInfo',
        args: {
            id: '$id:pk',
        },
    },
    createAnnotationsAndEntries: {
        operation: 'executeBatch',
        args: ['$batch'],
    },
    createAnnotationListEntries: {
        operation: 'executeBatch',
        args: ['$batch'],
    },
    findAnnotationEntryById: {
        operation: 'findObject',
        collection: 'sharedAnnotationListEntry',
        args: {
            id: '$id:pk',
        },
    },
    findSingleAnnotationEntryByListPage: {
        operation: 'findObject',
        collection: 'sharedAnnotationListEntry',
        args: [
            {
                sharedList: '$sharedList:pk',
                normalizedPageUrl: '$normalizedPageUrl:string',
            },
            { limit: 1 },
        ],
    },
    findAnnotationEntriesByCreatorAndPageUrl: {
        operation: 'findObjects',
        collection: 'sharedAnnotationListEntry',
        args: [
            {
                creator: '$creator:pk',
                sharedList: '$sharedList:pk',
                normalizedPageUrl: '$normalizedPageUrl:string',
            },
        ],
    },
    findAnnotationEntriesByListPages: {
        operation: 'findObjects',
        collection: 'sharedAnnotationListEntry',
        args: [
            {
                sharedList: '$sharedList:pk',
                normalizedPageUrl: { $in: '$normalizedPageUrls:array:string' },
            },
            { order: [['createdWhen', ANNOTATION_LIST_ENTRY_ORDER]] },
        ],
    },
    findAnnotationEntriesByListAfterTime: {
        operation: 'findObjects',
        collection: 'sharedAnnotationListEntry',
        args: [
            {
                sharedList: '$sharedList:pk',
                updatedWhen: { $gt: '$from:number' },
            },
            { order: [['createdWhen', ANNOTATION_LIST_ENTRY_ORDER]] },
        ],
    },
    findAnnotationEntriesByList: {
        operation: 'findObjects',
        collection: 'sharedAnnotationListEntry',
        args: [
            {
                sharedList: '$sharedList:pk',
            },
            { order: [['createdWhen', ANNOTATION_LIST_ENTRY_ORDER]] },
        ],
    },
    findAnnotationEntriesByLists: {
        operation: 'findObjects',
        collection: 'sharedAnnotationListEntry',
        args: {
            sharedList: { $in: '$sharedLists:array:pk' },
        },
    },
    findAnnotationEntriesByListsOnPage: {
        operation: 'findObjects',
        collection: 'sharedAnnotationListEntry',
        args: {
            sharedList: { $in: '$sharedLists:array:pk' },
            normalizedPageUrl: '$normalizedPageUrl:string',
        },
    },
    findAnnotationsByIds: {
        operation: 'findObjects',
        collection: 'sharedAnnotation',
        args: {
            id: { $in: '$ids:array:pk' },
        },
    },
    findAnnotationById: {
        operation: 'findObject',
        collection: 'sharedAnnotation',
        args: {
            id: '$id:pk',
        },
    },
    findAnnotationsByCreatorAndPageUrl: {
        operation: 'findObjects',
        collection: 'sharedAnnotation',
        args: {
            creator: '$creator:pk',
            normalizedPageUrl: '$normalizedPageUrl:pk',
        },
    },
    findAnnotationEntriesForAnnotation: {
        operation: 'findObjects',
        collection: 'sharedAnnotationListEntry',
        args: {
            sharedAnnotation: '$sharedAnnotation:pk',
        },
    },
    findAnnotationEntriesForAnnotations: {
        operation: 'findObjects',
        collection: 'sharedAnnotationListEntry',
        args: {
            sharedAnnotation: { $in: '$sharedAnnotations:array:pk' },
        },
    },
    deleteAnnotationEntries: {
        operation: 'executeBatch',
        args: ['$batch'],
    },
    deleteAnnotations: {
        operation: 'executeBatch',
        args: ['$batch'],
    },
    updateAnnotationComment: {
        operation: 'updateObjects',
        collection: 'sharedAnnotation',
        args: [
            { id: '$id:pk' },
            {
                comment: '$comment:string',
                updatedWhen: '$updatedWhen:number',
            },
        ],
    },
    updateAnnotationHighlight: {
        operation: 'updateObjects',
        collection: 'sharedAnnotation',
        args: [
            { id: '$id:pk' },
            {
                body: '$body:string',
                updatedWhen: '$updatedWhen:number',
            },
        ],
    },
    updateAnnotationColor: {
        operation: 'updateObjects',
        collection: 'sharedAnnotation',
        args: [
            { id: '$id:pk' },
            { color: '$color:string', updatedWhen: '$updatedWhen:number' },
        ],
    },
    createListRole: {
        operation: 'executeBatch',
        args: [
            [
                {
                    placeholder: 'role',
                    operation: 'createObject',
                    collection: 'sharedListRole',
                    args: {
                        createdWhen: '$createdWhen:timestamp',
                        updatedWhen: '$updatedWhen:timestamp',
                        roleID: '$roleID:timestamp',
                        sharedList: '$sharedList:pk',
                        user: '$user:pk',
                    },
                },
                {
                    placeholder: 'roleByUser',
                    operation: 'createObject',
                    collection: 'sharedListRoleByUser',
                    args: {
                        createdWhen: '$createdWhen:timestamp',
                        updatedWhen: '$updatedWhen:timestamp',
                        roleID: '$roleID:timestamp',
                        sharedList: '$sharedList:pk',
                        user: '$user:pk',
                    },
                },
            ],
        ],
    },
    removeListRole: {
        operation: 'executeBatch',
        args: [
            [
                {
                    placeholder: 'role',
                    operation: 'deleteObject',
                    collection: 'sharedListRole',
                    args: {
                        sharedList: '$sharedList:pk',
                        user: '$user:pk',
                    },
                },
                {
                    placeholder: 'roleByUser',
                    operation: 'deleteObject',
                    collection: 'sharedListRoleByUser',
                    args: {
                        sharedList: '$sharedList:pk',
                        user: '$user:pk',
                    },
                },
            ],
        ],
    },
    updateListRole: {
        operation: 'updateObject',
        collection: 'sharedListRole',
        args: [
            {
                sharedList: '$sharedList:pk',
                user: '$user:pk',
            },
            {
                roleID: '$roleID:number',
            },
        ],
    },
    findListRole: {
        operation: 'findObject',
        collection: 'sharedListRole',
        args: {
            sharedList: '$sharedList:pk',
            user: '$user:pk',
        },
    },
    findListRoles: {
        operation: 'findObjects',
        collection: 'sharedListRole',
        args: {
            sharedList: '$sharedList:pk',
        },
    },
    findListRolesByUser: {
        operation: 'findObjects',
        collection: 'sharedListRoleByUser',
        args: {
            user: '$user:pk',
        },
    },
    findListRolesByUserForList: {
        operation: 'findObjects',
        collection: 'sharedListRoleByUser',
        args: {
            user: '$user:pk',
            sharedList: '$sharedList:pk',
        },
    },
    findListRolesByUserForLists: {
        operation: 'findObjects',
        collection: 'sharedListRoleByUser',
        args: {
            user: '$user:pk',
            sharedList: { $in: '$sharedLists:pk[]' },
        },
    },
    createListKey: {
        operation: 'createObject',
        collection: 'sharedListKey',
    },
    findKey: {
        operation: 'findObject',
        collection: 'sharedListKey',
        args: { id: '$id:pk', sharedList: '$sharedList:fk' },
    },
    findKeys: {
        operation: 'findObjects',
        collection: 'sharedListKey',
        args: {
            id: { $in: '$ids:pk[]' },
            sharedList: '$sharedList:fk',
        },
    },
    findKeysByList: {
        operation: 'findObjects',
        collection: 'sharedListKey',
        args: {
            sharedList: '$sharedList:pk',
        },
    },
    findKeysByLists: {
        operation: 'findObjects',
        collection: 'sharedListKey',
        args: {
            sharedList: { $in: '$sharedLists:pk[]' },
        },
    },
    findListKey: {
        operation: 'findObject',
        collection: 'sharedListKey',
        args: {
            sharedList: '$sharedList:pk',
            id: '$id:string',
        },
    },
    findSharedListTree: {
        operation: 'findObject',
        collection: 'sharedListTree',
        args: { sharedList: '$sharedList:fk' },
    },
    findSharedListTrees: {
        operation: 'findObjects',
        collection: 'sharedListTree',
        args: { sharedList: { $in: '$sharedLists:fk[]' } },
    },
    findSharedListTreesByParent: {
        operation: 'findObjects',
        collection: 'sharedListTree',
        args: { parentListId: '$parentListId:string' },
    },
    updateSharedListTreeOrder: {
        operation: 'updateObjects',
        collection: 'sharedListTree',
        args: [
            { sharedList: '$sharedList:fk' },
            {
                order: '$order:number',
                updatedWhen: '$updatedWhen:number',
            },
        ],
    },
    deleteSharedListTree: {
        operation: 'deleteObjects',
        collection: 'sharedListTree',
        args: {
            sharedList: '$sharedList:fk',
        },
    },
    deleteListKey: {
        operation: 'deleteObjects',
        collection: 'sharedListKey',
        args: {
            sharedList: '$sharedList:pk',
            id: '$id:string',
        },
    },
    deleteListKeys: {
        operation: 'deleteObjects',
        collection: 'sharedListKey',
        args: {
            sharedList: '$sharedList:pk',
            id: { $in: '$ids:array:pk' },
        },
    },
    deleteListEmailInvite: {
        operation: 'deleteObject',
        collection: 'sharedListEmailInvite',
        args: {
            id: '$id:string',
        },
    },
    createFingerprintsAndLocators: {
        operation: 'executeBatch',
        args: ['$batch'],
    },
    findFingerprintInLists: {
        operation: 'findObjects',
        collection: 'sharedContentFingerprint',
        args: {
            fingerprint: '$fingerprint:array',
            sharedList: { $in: '$sharedLists:array:pk' },
        },
    },
    findFingerprintsInListsByUrl: {
        operation: 'findObjects',
        collection: 'sharedContentFingerprint',
        args: {
            normalizedUrl: '$normalizedUrl:string',
            sharedList: { $in: '$sharedLists:array:pk' },
        },
    },
    findFingerprintsByUrl: {
        operation: 'findObjects',
        collection: 'sharedContentFingerprint',
        args: {
            normalizedUrl: '$normalizedUrl:string',
        },
    },
    createUploadLocator: {
        operation: 'createObject',
        collection: 'sharedContentLocator',
    },
    findLocatorsInListsByUrl: {
        operation: 'findObjects',
        collection: 'sharedContentLocator',
        args: {
            normalizedUrl: '$normalizedUrl:string',
            sharedList: { $in: '$sharedLists:array:pk' },
        },
    },
    findLocatorsInList: {
        operation: 'findObjects',
        collection: 'sharedContentLocator',
        args: {
            sharedList: '$sharedList:string',
        },
    },
    findLocatorsInListByLocationScheme: {
        operation: 'findObjects',
        collection: 'sharedContentLocator',
        args: {
            sharedList: '$sharedList:string',
            locationScheme: '$scheme:string',
        },
    },
    findLocatorsInListByUrl: {
        operation: 'findObjects',
        collection: 'sharedContentLocator',
        args: {
            normalizedUrl: '$normalizedUrl:string',
            sharedList: '$sharedList:string',
        },
    },
    findLocatorsByUrl: {
        operation: 'findObjects',
        collection: 'sharedContentLocator',
        args: {
            normalizedUrl: '$normalizedUrl:string',
        },
    },
    findLocatorsByUrlAndCreator: {
        operation: 'findObjects',
        collection: 'sharedContentLocator',
        args: {
            creator: '$creator:string',
            normalizedUrl: '$normalizedUrl:string',
        },
    },
}
