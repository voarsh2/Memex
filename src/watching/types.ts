export interface Watch {
    /** In the reader's words. Empty for any change which matters */
    lookFor?: string
}

/** The normalized watch passed to change judging and background grabbing. */
export interface EffectivePageWatch {
    lookFor: string[]
    anyChange?: boolean
}

/** A saved page, or all the pages of a space */
export type WatchTarget = { pageUrl: string } | { listId: number }

/**
 * One thing to tell the reader of. Lists of updates only know this shape, so
 * anything with something to say can add its own kind
 */
export interface PageUpdate {
    kind: 'page-changed'
    pageUrl: string
    fullUrl: string
    title: string
    at: number
    summary: string
    /** What to open for it: here the id of the copy holding the change */
    ref: string
    /** It is something being watched for */
    alert: boolean
    /** The page itself is watched, so that can be stopped from here */
    watched: boolean
}
