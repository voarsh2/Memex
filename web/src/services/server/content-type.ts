import { EVENT_PROVIDER_URLS } from '@worldbrain/memex-common/ts/constants'

export type ContentType = 'pages' | 'twitter' | 'videos' | 'events' | 'pdf'

/** Whether a normalized URL belongs to a content-type filter. */
export function isOfContentType(type: string, normalizedUrl: string): boolean {
    switch (type) {
        case 'twitter':
            return normalizedUrl.startsWith('twitter.com')
        case 'videos':
            return (
                normalizedUrl.includes('youtube.com') ||
                normalizedUrl.includes('vimeo.com')
            )
        case 'events':
            return EVENT_PROVIDER_URLS.some((url) =>
                normalizedUrl.includes(url),
            )
        case 'pdf':
            return normalizedUrl.endsWith('.pdf')
        case 'pages':
            return true
        default:
            return true
    }
}
