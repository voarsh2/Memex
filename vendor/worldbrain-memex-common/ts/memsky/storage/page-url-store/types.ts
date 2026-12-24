import type { PostDataToIndex, PostDataToDelete } from '../../types'

export interface BlueskyPostDoc {
    blueskyPostRecordKey: string
    blueskyPostAuthorDid: string
    /** Only defined if post is a reply to another post. */
    blueskyParentPostRecordKey?: string
    /** Only defined if post is a reply to another post AND that post is of a different author. */
    blueskyParentPostAuthorDid?: string
    languages: string[]
    createdWhen: number
}

export interface BlueskyPostLinkDoc {
    blueskyPostId: string
    normalizedPageUrl: string
}

export interface NormalizedPageUrlDoc {
    normalizedPageUrl: string
    updatedWhen: number
}

export interface PageUrlStoreStorageModuleInterface {
    /**
     * Deletes a Bluesky post and its associated links
     */
    deletePost(post: PostDataToDelete): Promise<void>

    /**
     * Indexes a single post with its links for continuous indexing via Jetstream API
     */
    indexPostWithLinksForJetstream(
        post: PostDataToIndex,
        opts?: { now?: number },
    ): Promise<void>

    /**
     * Indexes multiple posts with their links for backfill indexing
     */
    indexPostsWithLinksForBackfill(
        posts: PostDataToIndex[],
        opts?: { now?: number },
    ): Promise<void>

    /**
     * Finds indexed Bluesky posts by a normalized page URL
     */
    findBlueskyPostsByNormalizedPageUrl(params: {
        normalizedPageUrl: string
    }): Promise<BlueskyPostDoc[]>
}
