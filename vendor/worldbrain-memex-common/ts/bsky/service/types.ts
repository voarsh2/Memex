export interface BlueskyServiceInterface {
    initiateOAuthFlow: () => Promise<
        { authUrl: string; error: null } | { error: 'storage-error' }
    >
}

export interface CreateNewLinkFromMentionParams {
    postId?: string
    parentId?: string
    rootId?: string
}
