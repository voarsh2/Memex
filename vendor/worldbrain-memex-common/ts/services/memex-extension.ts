export interface MemexOpenLinkParams {
    originalPageUrl: string | undefined
    sharedListId?: string
    isCollaboratorLink?: boolean
    isOwnLink?: boolean
}
export interface MemexOpenLinkDetail extends MemexOpenLinkParams {
    requestId: number
}
export interface MemexRequestHandledDetail {
    requestId: number
}

export const MEMEX_OPEN_LINK_EVENT_NAME = 'memex:open-link'
export const MEMEX_REQUEST_FOLLOWEDLISTENTRY_FETCH_EVENT_NAME =
    'memex:request-followed-list-entry-fetch'
export const MEMEX_REQUEST_HANDLED_EVENT_NAME = 'memex:request-handled'
