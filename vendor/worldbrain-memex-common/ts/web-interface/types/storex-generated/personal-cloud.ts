export type DataUsageEntry = {
    createdWhen: number
    collection: string
    objectId: string
    action: number
}

export type PersonalCloudError = {
    createdWhen: number
    type: number
    data: string
}

export type PersonalDeviceInfo = {
    type: string
    os: string
    browser?: string
    product: string
    name?: string
    createdWhen: number
    updatedWhen: number
}

export type PersonalDataChange = {
    type: string
    collection: string
    objectId: string
    info?: any
    createdWhen: number
}

export type PersonalUsageEntry = {
    collection: string
    objectId: string
    action: number
    createdWhen: number
}

export type PersonalBlockStats = {
    usedBlocks: number
    createdWhen: number
}

export type PersonalAnnotation = {
    localId: string
    body?: string
    color?: string
    comment?: string
    createdWhen: number
    updatedWhen: number
}

export type PersonalAnnotationSelector = {
    selector: any
    createdWhen: number
    updatedWhen: number
}

export type PersonalTextTemplate = {
    localId: string
    title: string
    code: string
    order?: number
    isFavourite: boolean
    createdWhen: number
    updatedWhen: number
    outputFormat?: string
}

export type PersonalAnnotationListEntry = {
    createdWhen: number
    updatedWhen: number
}

export type PersonalAnnotationPrivacyLevel = {
    localId: number
    privacyLevel: number
    createdWhen: number
    updatedWhen: number
}

export type PersonalAnnotationShare = {
    remoteId: string
    excludeFromLists: boolean
    createdWhen: number
    updatedWhen: number
}

export type PersonalListShare = {
    remoteId: string
    private?: boolean
    createdWhen: number
    updatedWhen: number
}

export type PersonalList = {
    name: string
    type?: string
    localId: number
    isDeletable: boolean
    isNestable: boolean
    createdWhen: number
    updatedWhen: number
}

export type PersonalListDescription = {
    description: string
    createdWhen: number
    updatedWhen: number
}

export type PersonalListEntry = {
    createdWhen: number
    updatedWhen: number
}

export type PersonalListEntryDescription = {
    description: string
    createdWhen: number
    updatedWhen: number
}

export type PersonalListTree = {
    /** A materialized path, containing personalList IDs of all ancestors of this tree delimited by comma in order from oldest to youngest. e.g., "a,b,c" */
    path?: string
    /** A materialized path, containing local customLists IDs of all ancestors of this tree delimited by comma in order from oldest to youngest. e.g., "a,b,c" */
    localPath: string | null
    localParentListId: number | null
    localLinkTarget: number | null
    localListId: number | null
    localId: number
    order: number
    createdWhen: number
    updatedWhen: number
}

export type PersonalFollowedList = {
    type?: string
    sharedList: string
    createdWhen: number
    updatedWhen: number
}

export type PersonalContentMetadata = {
    canonicalUrl: string
    /** Corresponds to the title field on local `pages` docs */
    title?: string
    lang?: string
    description?: string
    doi?: string
    /** Corresponds to the title field on local `pageMetadata` docs */
    metadataTitle?: string
    annotation?: string
    sourceName?: string
    journalName?: string
    journalPage?: string
    journalIssue?: string
    journalVolume?: string
    previewImageUrl?: string
    releaseDate?: number
    accessDate?: number
    createdWhen: number
    updatedWhen: number
}

export type PersonalContentLocator = {
    locationType: string
    location: string
    format: string
    originalLocation: string
    locationScheme: string
    primary: boolean
    valid: boolean
    version: number
    localId?: string
    fingerprintScheme?: string
    fingerprint?: string
    lastVisited?: number
    status?: string
    contentSize?: number
    createdWhen: number
    updatedWhen: number
}

export type PersonalContentEntity = {
    localId: number
    order: number
    name: string
    isPrimary: boolean
    additionalName?: string
}

export type PersonalContentRead = {
    readWhen: number
    readDuration?: number
    scrollMaxPercentage?: number
    scrollEndPercentage?: number
    scrollMaxPixel?: number
    scrollEndPixel?: number
    pageTotal?: number
    pageEnd?: number
    pageMax?: number
    createdWhen: number
    updatedWhen: number
}

export type PersonalBookmark = {
    createdWhen: number
    updatedWhen: number
}

export type PersonalTag = {
    name: string
    createdWhen: number
    updatedWhen: number
}

export type PersonalTagConnection = {
    collection: string
    objectId: string
    createdWhen: number
    updatedWhen: number
}

export type PersonalReadwiseAction = {
    createdWhen: number
    updatedWhen: number
}

export type PersonalTwitterAction = {
    createdWhen: number
    updatedWhen: number
}

export type PersonalDataFetchAction = {
    createdWhen: number
    updatedWhen: number
}

export type PersonalMemexSetting<T = any> = {
    name: string
    value: T
    createdWhen: number
    updatedWhen: number
}
