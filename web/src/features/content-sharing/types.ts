type BoolStr = 'true' | 'false'

export interface ContentSharingQueryParams {
    key?: string
    /** Exists to prevent the reader automatically opening pages in the extension. */
    noAutoOpen?: BoolStr
    /** One-shot request from Continue to restore a saved reading position. */
    resumeReading?: BoolStr
    consumption?: string
    q?: string
    fromDate?: string
    toDate?: string
    annotationId?: string
    fromListEntry?: string
    toListEntry?: string
    fromAnnotEntry?: string
    toAnnotEntry?: string
    fromReply?: string
    toReply?: string
}
