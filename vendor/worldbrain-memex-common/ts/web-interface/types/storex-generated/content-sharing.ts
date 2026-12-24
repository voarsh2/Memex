import { HighlightColor } from '../../../common-ui/components/highlightColorPicker/types'
import { RGBAColor } from '../../../annotations/types'

export type SharedList = {
    createdWhen: number
    updatedWhen: number
    title: string
    type?: string
    platform?: string
    description?: string
    private?: boolean
}

export type SharedListCreatorInfo = {
    localListId: number
}

export type SharedContentFingerprint = {
    normalizedUrl: string
    fingerprintScheme: string
    fingerprint: string
}

export type SharedContentLocator = {
    normalizedUrl: string
    originalUrl: string
    location?: string
    locationScheme?: string
}

export type SharedListEntry = {
    createdWhen: number
    updatedWhen: number
    entryTitle?: string
    normalizedUrl: string
    originalUrl: string
    reference?: { id; type }
}

export type SharedListRole = {
    createdWhen: number
    updatedWhen: number
    roleID: number
}

export type SharedListRoleByUser = {
    createdWhen: number
    updatedWhen: number
    roleID: number
}

export type SharedListKey = {
    createdWhen: number
    updatedWhen: number
    expiresWhen?: number
    singleUse?: boolean
    disabled?: boolean
    roleID: number
}

export type SharedListEmailInvite = {
    user?: string
    email: string
    createdWhen: number
    acceptedWhen?: number
}

export type SharedPageInfo = {
    createdWhen: number
    updatedWhen: number
    normalizedUrl: string
    originalUrl: string
    fullTitle?: string
}

export type SharedAnnotation = {
    normalizedPageUrl: string
    createdWhen: number
    uploadedWhen: number
    updatedWhen: number
    body?: string
    comment?: string
    selector?: string
    color?: HighlightColor['id']
}

export type SharedAnnotationListEntry = {
    createdWhen: number
    uploadedWhen: number
    updatedWhen: number
    normalizedPageUrl: string
}

export type SharedListDeleteAction = {
    listMemberIdsConcat: string
}

export type SharedListTree = {
    /** A materialized path, containing IDs of all ancestors of this tree delimited by comma in order from oldest to youngest. e.g., "a,b,c" */
    path: string
    order: number
    createdWhen: number
    updatedWhen: number
}
