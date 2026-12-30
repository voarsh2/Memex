import { isOrdinaryAddress } from './address'

/** The address a Wayback Machine capture is of, if this is one */
export function originalOfArchived(fullUrl: string): string | null {
    const match = fullUrl?.match(
        /^https?:\/\/web\.archive\.org\/web\/\d{1,14}([a-z]{2}_)?\/(.+)$/,
    )
    if (!match) {
        return null
    }
    const original = match[2]
    return /^https?:/.test(original) ? original : `http://${original}`
}

/**
 * The Wayback Machine's capture of a page nearest to a time, or the newest one.
 * None for addresses which should not be told to another service.
 */
export function webArchiveUrl(fullUrl: string, near?: number): string | null {
    if (!isOrdinaryAddress(fullUrl)) {
        return null
    }
    // As YYYYMMDDhhmmss, in UTC
    const time = near
        ? new Date(near).toISOString().replace(/\D/g, '').slice(0, 14) + '/'
        : ''
    return `https://web.archive.org/web/${time}${fullUrl}`
}
