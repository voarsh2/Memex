import type {
    SharedListKeyReference,
    SharedListReference,
    SharedListRoleID,
} from '../types'
import type { AnnotationPrivacyLevels } from '../../annotations/types'
import type { SharedListKey } from '../../web-interface/types/storex-generated/content-sharing'
import type { SharedCollectionType } from '../storage/types'
import type { AutoPk } from '../../storage/types'

export interface SharedListKeyLink {
    link: string
    keyString?: string
    roleID: SharedListRoleID
}

export type ListShareResult = {
    collabKey: string
    remoteListId: string
    links: SharedListKeyLink[]
    annotationLocalToRemoteIdsDict: { [localId: string]: AutoPk }
}

export type ProcessSharedListKeyResult =
    | 'no-key-present'
    | 'not-authenticated'
    | 'success'
    | 'denied'
    | 'not-supported-route'

export interface ListKeysServiceInterface {
    getCurrentKey(): string | null
    hasCurrentKey(): boolean
    processCurrentKey: (opts?: {
        type?: SharedCollectionType
    }) => Promise<{ result: ProcessSharedListKeyResult }>
    deleteKeyLink: (params: {
        link: string
        listReference: SharedListReference
    }) => Promise<void>
    generateKeyLink: (params: {
        key: Pick<SharedListKey, 'roleID' | 'disabled'>
        listReference: SharedListReference
        listKeyReference?: SharedListKeyReference
    }) => Promise<SharedListKeyLink>
    getExistingKeyLinksForList: (params: {
        listReference: SharedListReference
    }) => Promise<{ links: SharedListKeyLink[] }>
}

export interface ListSharingServiceInterface {
    ensureRemoteAnnotationIdsExistForList(
        localListId: number,
    ): Promise<{ [localAnnotId: string]: AutoPk }>
    shareList(params: {
        localListId: number
        remoteListId?: AutoPk
        collabKey?: AutoPk
        isPrivate?: boolean
        annotationLocalToRemoteIdsDict: { [localId: string]: AutoPk }
    }): Promise<SharedListData>
}

export interface AnnotationSharingServiceInterface {
    getAnnotationSharingState(params: {
        annotationUrl: string
    }): Promise<AnnotationSharingState>
    getAnnotationSharingStates(params: {
        annotationUrls: string[]
    }): Promise<AnnotationSharingStates>
    addAnnotationToLists(params: {
        listIds: number[]
        annotationUrl: string
        protectAnnotation?: boolean
        skipListExistenceCheck?: boolean
    }): Promise<AnnotationSharingState>
    removeAnnotationFromList(params: {
        listId: number
        annotationUrl: string
    }): Promise<AnnotationSharingState>
    removeAnnotationFromAllLists(options: {
        annotationUrl: string
        setBulkShareProtected?: boolean
        /** Set this to skip DB potentially unneeded lookups (likely only relevant for in-class usage). */
        sharingState?: AnnotationSharingState
    }): Promise<AnnotationSharingState>
    setAnnotationLists(params: {
        listIds: number[]
        annotationUrl: string
    }): Promise<AnnotationSharingState>
    setAnnotationPrivacyLevel(params: {
        annotationUrl: string
        keepListsIfUnsharing?: boolean
        privacyLevel: AnnotationPrivacyLevels
    }): Promise<AnnotationSharingState>
    shareAnnotation(options: {
        annotationUrl: string
        shareToParentPageLists?: boolean
        remoteAnnotationId?: string | number
        excludeFromLists?: boolean
        setBulkShareProtected?: boolean
        skipPrivacyLevelUpdate?: boolean
        /** Set this to skip DB potentially unneeded lookups (likely only relevant for in-class usage). */
        sharingState?: AnnotationSharingState
    }): Promise<AnnotationSharingState>
}

export interface SharedListData {
    remoteListId: string
    /**
     * Resolves with the sharing states of all list member annotations that
     * change to being selectively shared upon list share.
     */
    annotationSharingStatesPromise: Promise<AnnotationSharingStates>
    linksPromise: Promise<SharedListKeyLink[]>
}

export interface AnnotationSharingState {
    hasLink: boolean
    remoteId?: string | number
    sharedListIds: number[]
    privateListIds: number[]
    privacyLevel: AnnotationPrivacyLevels
}

export interface AnnotationSharingStates {
    [annotationUrl: string]: AnnotationSharingState
}

export type GenerateServerID = (collectionName: string) => number | string
