import type { AutoPk, IdField } from '../../storage/types'
import type {
    PreparedAnnotationReply,
    PreparedThread,
} from '../../content-conversations/storage/types'
import type {
    GetAnnotationListEntriesResult,
    GetAnnotationsResult,
    GetListTreeRolesResult,
    RetrieveListResult,
    SharedCollectionType,
} from '../storage/types'
import type { ObjectWithReferences } from '../../storage/references'
import type {
    SharedListEntry,
    SharedListEntryReference,
    SharedListEmailInvite,
    SharedListKey,
    SharedListRoleID,
    SharedListReference,
    SharedAnnotationReference,
    SharedList,
} from '../types'

export interface ContentSharingUserDirectory {
    resolveUserEmails(
        userIds: string[],
    ): Promise<{ [userId: string]: string }>
}

export interface ContentSharingInviteDelivery {
    sendPrivateListEmailInvite(
        emailAddress: string,
        details: Pick<SharedListKey, 'expiresWhen' | 'roleID'> & {
            spaceName: string
            spaceURLwithKey: string
        },
    ): Promise<{ status: 'success' | 'failure' }>
}

export interface ContentSharingPdfAccess {
    createDownloadUrl(uploadId: string): Promise<string>
}

type CreatePageLinkCommonArgs = {
    fullPageUrl: string
    uploadedPdfParams?: {
        uploadId: string
        fingerprints: string[]
        title: string
    }
    now?: number
}

export interface ContentSharingBackendInterface {
    loadCollectionDetails(
        params: {
            listId: AutoPk
            keyString?: string
        } & (
            | {
                  entryId?: AutoPk
              }
            | {
                  normalizedPageUrl?: string
              }
        ),
    ): Promise<CollectionDetailsResult>
    loadCollectionDetailsPage(params: {
        listId: AutoPk
        from: number
    }): Promise<CollectionDetailsPageResult>
    loadAnnotationsWithThreads(params: {
        listId: string
        annotationIds: { [normalizedPageUrl: string]: AutoPk[] }
    }): Promise<AnnotationsWithThreadsResult>
    loadAnnotationReplies(params: {
        annotationId: AutoPk
        listId: AutoPk | null
    }): Promise<LoadAnnotationRepliesResult>
    loadPageAnnotationRefsForLists(params: {
        listIds: AutoPk[]
        normalizedPageUrl: string
    }): Promise<LoadPageAnnotationRefsForListsResult>
    loadLocalDataForListEntry(params: {
        listId: AutoPk
        normalizedPageUrl: string
        opts: {
            needAnnotsFlag?: boolean
            needLocalList?: boolean
        }
    }): Promise<LoadLocalDataForListEntryResult>
    loadUserFollowedLists(): Promise<LoadUserFollowedListsResult>
    loadEntriesForLists(params: {
        listIds: Array<{
            listId: AutoPk
            from?: number
        }>
    }): Promise<LoadEntriesForListsResult>

    createListEmailInvite(params: {
        listId: AutoPk
        email: string
        roleID: SharedListRoleID
        now?: number
    }): Promise<CreateListInviteResult>
    acceptListEmailInvite(params: {
        keyString: string
        now?: number
    }): Promise<AcceptListInviteResult>
    loadListEmailInvites(params: {
        listReference: SharedListReference
    }): Promise<LoadListInvitesResult>
    deleteListEmailInvite(params: {
        keyString: string
    }): Promise<DeleteListInviteResult>

    processListKey(params: {
        keyString: string
        listId: number | string
        type?: SharedCollectionType
        allowOwnKeyProcessing?: boolean
    }): Promise<{ success: boolean }>
    createPageLink(
        params: CreatePageLinkCommonArgs &
            (
                | {
                      /**
                       * @default 'standard'
                       */
                      pageLinkType?: 'standard'
                  }
                | {
                      pageLinkType: 'bsky'
                      bskyPostRef: string
                      bskyBotMentionPostRef: string
                  }
            ),
    ): Promise<{
        remoteListId: AutoPk
        remoteListEntryId: AutoPk
    }>

    addRemoteUrlsToList(options: {
        listReference: SharedListReference
        fullPageUrls: string[]
    }): Promise<{ [normalizedUrl: string]: SharedListEntry & IdField }>
}

export type CollectionDetailsResult =
    | { status: 'success'; data: CollectionDetailsData }
    | { status: 'not-found' }
    | { status: 'permission-denied'; data: CollectionDetailsDeniedData }

export type CreateListInviteResult =
    | { status: 'success'; keyString: string }
    | { status: 'permission-denied' }
    | { status: 'unavailable'; capability: 'email-invites' }

export type AcceptListInviteResult =
    | { status: 'success' }
    | { status: 'not-found' }
    | { status: 'permission-denied' }

export type LoadListInvitesResult =
    | {
          status: 'success'
          data: Array<
              SharedListEmailInvite & {
                  id: AutoPk
                  sharedListKey: AutoPk
                  roleID: SharedListRoleID
              }
          >
      }
    | { status: 'not-found' }
    | { status: 'permission-denied' }

export type DeleteListInviteResult =
    | { status: 'success' }
    | { status: 'not-found' }
    | { status: 'permission-denied' }

export interface CollectionDetailsData {
    retrievedList: RetrieveListResult
    rolesByList: { [listId: string]: GetListTreeRolesResult }
    usersToLoad: AutoPk[]
    annotationEntries: GetAnnotationListEntriesResult
    annotations?: GetAnnotationsResult
    threads?: PreparedThread[]
    collaborationKey?: string
}
export interface CollectionDetailsDeniedData {
    listTitle: string
    creator: AutoPk
}

export type CollectionDetailsPageResult =
    | { status: 'success'; data: CollectionDetailsPageData }
    | { status: 'not-found' }
    | { status: 'permission-denied' }
export interface CollectionDetailsPageData {
    entries: Array<
        ObjectWithReferences<
            SharedListEntry,
            SharedListEntryReference,
            {
                creator: 'user-reference'
                sharedList: 'shared-list-reference'
            }
        >
    >
}

export type AnnotationsWithThreadsResult =
    | { status: 'success'; data: AnnotationsWithThreadsData }
    | { status: 'not-found' }
    | { status: 'permission-denied' }
export interface AnnotationsWithThreadsData {
    annotations: GetAnnotationsResult
    threads: PreparedThread[]
    usersToLoad: AutoPk[]
}
export type LoadAnnotationRepliesResult =
    | { status: 'success'; data: LoadAnnotationRepliesData }
    | { status: 'not-found' }
    | { status: 'permission-denied' }

export interface LoadAnnotationRepliesData {
    replies: PreparedAnnotationReply[]
}

export type LoadPageAnnotationRefsForListsResult = {
    [listId: string]:
        | { status: 'success'; data: SharedAnnotationReference[] }
        | { status: 'not-found' }
        | { status: 'permission-denied' }
}

export type LoadLocalDataForListEntryResult =
    | { status: 'success'; data: LocalDataForListEntry }
    | { status: 'not-found' }
    | { status: 'permission-denied' }

export interface LocalDataForListEntry {
    hasAnnotationsFromOthers?: boolean
    sharedListEntryId: string
    localListId?: number
}

export type LoadUserFollowedListsResult =
    | {
          status: 'success'
          data: Array<SharedList & { id: AutoPk; creator: AutoPk }>
      }
    | { status: 'permission-denied' }

export type LoadEntriesForListsResult = {
    [listId: string]:
        | { status: 'success'; data: LoadEntriesForListData }
        | { status: 'not-found' }
        | { status: 'permission-denied' }
}

export interface LoadEntriesForListData {
    annotationListEntries: GetAnnotationListEntriesResult
    listEntries: ObjectWithReferences<
        SharedListEntry,
        SharedListEntryReference,
        { creator: 'user-reference'; sharedList: 'shared-list-reference' }
    >[]
}
