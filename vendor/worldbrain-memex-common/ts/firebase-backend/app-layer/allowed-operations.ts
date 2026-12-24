import type { FunctionsBackendStorage } from '../types'

export const ALLOWED_STORAGE_MODULE_OPERATIONS: {
    [K in keyof FunctionsBackendStorage['modules']]?: {
        [operation: string]: true
    }
} = {
    contentSharing: {
        findListsByIDs: true,
        findKeysByLists: true,
        findListEntryByUrl: true,
        findListEntriesByList: true,
        findListEntriesByListAfterTime: true,
        findListEntriesByUrl: true,
        findListEntriesByUrls: true,
        findListEntryByListAndId: true,
        findListEntriesByListPaginated: true,
        findSingleEntryByUserAndUrl: true,
        findAnnotationsByIds: true,
        findAnnotationsByCreatorAndPageUrl: true,
        findSingleAnnotationEntryByListPage: true,
        findAnnotationEntriesByCreatorAndPageUrl: true,
        findAnnotationEntriesByListPages: true,
        findAnnotationEntriesByList: true,
        findAnnotationEntriesByLists: true,
        findAnnotationEntriesByListsOnPage: true,
        findAnnotationEntriesForAnnotations: true,
        findListRoles: true,
        findPageInfoByCreatorAndUrl: true,
        findListRolesByUser: true,
        findListsByCreator: true,
        findFingerprintInLists: true,
        findLocatorsInListsByUrl: true,
        findLocatorsInList: true,
        findLocatorsInListByUrl: true,
        findLocatorsByUrlAndCreator: true,
        findLocatorsByUrl: true,
    },
    contentConversations: {
        findThreadsByPages: true,
        findThreadByAnnotation: true,
        findThreadsByAnnotations: true,
        findRepliesByCreatorAndPageUrl: true,
        findRepliesByAnnotation: true,
        findRepliesByAnnotations: true,
    },
    activityFollows: {
        findFollow: true,
        findFollowsByCollection: true,
        findFollowsByEntity: true,
    },
    users: {
        findUsersByIds: true,
        findUserPublicProfilesByIds: true,
    },
    discordRetroSync: {
        getSyncEntryByChannel: true,
    },
    slackRetroSync: {
        getSyncEntryByChannel: true,
    },
}
