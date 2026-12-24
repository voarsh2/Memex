/**
 * Represents data of interest relating so a single a post from the Bluesky API.
 */
export interface PostDataToIndex {
    postRecordKey: string
    /** Only defined if post is a reply to another post. */
    parentPostRecordKey?: string
    /** Only defined if post is a reply to another post AND that post is of a different author. */
    parentPostAuthorDid?: string
    authorDid: string
    text: string
    links: string[]
    languages: string[]
    createdWhen: Date
}

export interface PostDataToDelete {
    postRecordKey: string
    authorDid: string
}
