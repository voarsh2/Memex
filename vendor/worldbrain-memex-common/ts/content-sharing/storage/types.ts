import type {
    SharedAnnotationListEntryReference,
    SharedAnnotationReference,
    SharedListReference,
    SharedAnnotation,
    SharedAnnotationListEntry,
    SharedList,
    SharedListEntryReference,
    SharedListEntry,
    SharedListRole,
    SharedListRoleReference,
    SharedListTree,
    SharedListTreeReference,
} from '../types'
import type { UserReference } from '../../web-interface/types/users'
import type {
    AutoPkStorageReference,
    ObjectWithReferences,
} from '../../storage/references'

export enum SharedCollectionType {
    PageLink = 'page-link',
}

export type GetAnnotationListEntriesElement = SharedAnnotationListEntry & {
    reference: SharedAnnotationListEntryReference
    creator: UserReference
    sharedAnnotation: SharedAnnotationReference
    sharedList: SharedListReference
}
export type GetAnnotationListEntriesResult = {
    [normalizedPageUrl: string]: GetAnnotationListEntriesElement[]
}
export type GetAnnotationsResult = {
    [linkId: string]: SharedAnnotation & {
        reference: SharedAnnotationReference
        creator: UserReference
        linkId: string
    }
}

export interface RetrieveListResult {
    sharedList: ObjectWithReferences<
        SharedList,
        SharedListReference,
        {
            creator: 'user-reference'
        }
    >
    sharedListTree: ObjectWithReferences<
        SharedListTree,
        SharedListTreeReference,
        {
            sharedList: 'shared-list-reference'
            parentListId: 'shared-list-reference'
        }
    > | null
    entries: Array<
        ObjectWithReferences<
            SharedListEntry & {
                sourceUrl: string
            },
            SharedListEntryReference,
            {
                sharedList: SharedListReference['type']
                creator: UserReference['type']
            }
        >
    >
    creator: AutoPkStorageReference<UserReference['type']>
}

export interface GetListTreeRoleParams {
    baseListReference: SharedListReference
}

export type GetListTreeRolesResult = Array<
    ObjectWithReferences<
        SharedListRole,
        SharedListRoleReference,
        {
            user: 'user-reference'
            sharedList: 'shared-list-reference'
        }
    >
>

export interface ContentSharingFirebaseConfig {
    opengraph_app_id: string
    cloudflare_worker_credentials: string
}
