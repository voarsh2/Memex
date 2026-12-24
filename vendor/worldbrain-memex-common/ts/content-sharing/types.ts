import { AutoPkStorageReference } from '../storage/references'

import * as generated from '../web-interface/types/storex-generated/content-sharing'
import {
    LocationSchemeType,
    FingerprintSchemeType,
} from '../personal-cloud/storage/types'
export type {
    SharedList,
    SharedListTree,
    SharedListEntry,
    SharedPageInfo,
    SharedAnnotation,
    SharedAnnotationListEntry,
    SharedListEmailInvite,
} from '../web-interface/types/storex-generated/content-sharing'

export type SharedListReference = AutoPkStorageReference<
    'shared-list-reference'
>
export type SharedListTreeReference = AutoPkStorageReference<
    'shared-list-tree-reference'
>
export type SharedListEntryReference = AutoPkStorageReference<
    'shared-list-entry-reference'
>
export type SharedListEmailInviteReference = AutoPkStorageReference<
    'shared-list-email-invite-reference'
>
export type SharedPageInfoReference = AutoPkStorageReference<
    'shared-page-info-reference'
>
export type SharedAnnotationReference = AutoPkStorageReference<
    'shared-annotation-reference'
>
export type SharedContentLocatorReference = AutoPkStorageReference<
    'shared-content-locator-reference'
>
export type SharedAnnotationListEntryReference = AutoPkStorageReference<
    'shared-annotation-list-entry-reference'
>

export type SharedListRole = generated.SharedListRole & {
    roleID: SharedListRoleID
}
export type SharedListRoleReference = AutoPkStorageReference<
    'shared-list-role-reference'
>
export type SharedListKey = generated.SharedListKey & {
    roleID: SharedListRoleID
}
export type SharedListKeyReference = AutoPkStorageReference<
    'shared-list-key-reference'
>

export type SharedContentLocator = generated.SharedContentLocator & {
    locationScheme: LocationSchemeType
}
export type SharedContentFingerprint = generated.SharedContentFingerprint & {
    fingerprintScheme: FingerprintSchemeType
}

export enum SharedListRoleID {
    Commenter = 100,
    SuggestOnly = 200,
    AddOnly = 400,
    ReadWrite = 800,
    Admin = 900,
    Owner = 1000,
}
