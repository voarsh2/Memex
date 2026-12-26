export const PAGE_LIST_ENTRY_ORDER = 'desc'
export const ANNOTATION_LIST_ENTRY_ORDER = 'asc'

/**
 * Memex's own servers no longer exist. Calls which the extension makes without
 * being asked are switched off with this.
 */
export const MEMEX_SERVERS_AVAILABLE: boolean = false

export const CLOUDFLARE_WORKER_URLS = {
    production: 'https://cloudfare-memex.memex.workers.dev',
    staging: 'https://cloudflare-memex-staging.memex.workers.dev',
    development: 'https://cloudflare-memex-staging.memex.workers.dev',
}

export const TWEET_ROUTE = '/get-tweet'
