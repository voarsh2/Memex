import type { AutoPk } from '../../storage/types'

export interface BskyOAuthState {
    state: string
    /** This is part of the PKCE flow */
    codeVerifier: string
    createdWhen: number
    expiresWhen: number
}

export interface BlueskyUser {
    did: string
    handle: string
    avatar: string
    displayName: string
    createdWhen: number
    updatedWhen: number
}

export interface BlueskyList {
    sharedList: AutoPk
    /**
     * The post reference of the original link post. (ATProto record reference, without the leading "at://")
     *
     * Should be in the format: USER_HANDLE.bsky.social/post/POST_ID
     */
    linkPostRef: string
    /**
     * The post reference of the bot mention post. (ATProto record reference, without the leading "at://")
     *
     * Should be in the format: USER_HANDLE.bsky.social/post/POST_ID
     */
    botMentionPostRef: string
    createdWhen: number
    updatedWhen: number
}
