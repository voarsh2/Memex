import { RETRIEVE_PDF_ROUTE } from '../pdf/uploads/constants'
import { CLOUDFLARE_WORKER_URLS } from '../content-sharing/storage/constants'
import {
    ContentFingerprint,
    ContentLocatorType,
    ContentLocatorFormat,
    LocationSchemeType,
} from '../personal-cloud/storage/types'
import { ContentLocator } from './types'
import { DEFAULT_TERM_SEPARATOR } from '@worldbrain/memex-stemmer/ts/constants'
import { PDF_PAGE_URL_PREFIX } from './constants'

const mergeStringArrays = (left: string[], right: string[]) => {
    return [...new Set([...left, ...right])]
}

export const mergeTermFields = (fieldName: string, left: any, right: any) => {
    const oldTerms = left?.[fieldName] ?? []
    const addedTerms = right?.[fieldName] ?? []
    return mergeStringArrays(oldTerms, addedTerms)
}

export function fingerprintsEqual(
    left: ContentFingerprint | ContentLocator,
    right: ContentFingerprint | ContentLocator,
) {
    return (
        left.fingerprintScheme === right.fingerprintScheme &&
        left.fingerprint === right.fingerprint
    )
}

export function fingerprintInArray(
    locators: Array<ContentFingerprint | ContentLocator>,
    fingerprint: ContentFingerprint,
) {
    return !!locators.find((locator) => fingerprintsEqual(locator, fingerprint))
}

/**
 * Given an internal Memex page URL/ID (i.e., one used for the ID of local extension `pages` collection),
 * determine whether or not it uses the base content locator's format.
 */
export function isMemexPageAPdf(page: { url: string | undefined }): boolean {
    return (
        page.url.startsWith(PDF_PAGE_URL_PREFIX) ||
        page.url.startsWith('https://' + PDF_PAGE_URL_PREFIX) ||
        page.url.startsWith('https://arxiv.org/pdf/')
    )
}

export function isTempPdfAccessUrl(url: string): boolean {
    return (
        url.startsWith(
            CLOUDFLARE_WORKER_URLS.production + RETRIEVE_PDF_ROUTE,
        ) || url.startsWith(CLOUDFLARE_WORKER_URLS.staging + RETRIEVE_PDF_ROUTE)
    )
}

/**
 * Given a URL available on the Internet, determine whether or not it points to a PDF file.
 */
export function doesUrlPointToPdf(url: string): boolean {
    return url.endsWith('.pdf') || isTempPdfAccessUrl(url)
}

export const buildBaseLocatorUrl = (
    uniqueId: string,
    format: ContentLocatorFormat,
): string => `https://memex.cloud/ct/${uniqueId}.${format}`

export function pickBestLocator(
    locators: ContentLocator[],
    opts?: {
        priority?: ContentLocatorType
        ignoreUploadLocators?: boolean
    },
): ContentLocator | null {
    if (!locators.length) {
        return null
    }

    const sortedLocators = locators.sort(
        (a, b) => (b.lastVisited ?? 0) - (a.lastVisited ?? 0),
    )
    const remoteLocators: ContentLocator[] = []
    const localLocators: ContentLocator[] = []

    for (const locator of sortedLocators) {
        if (
            locator.locationType === ContentLocatorType.Remote &&
            (opts?.ignoreUploadLocators
                ? locator.locationScheme !== LocationSchemeType.UploadStorage
                : true)
        ) {
            remoteLocators.push(locator)
        } else if (locator.locationType === ContentLocatorType.Local) {
            localLocators.push(locator)
        }
    }

    const locatorArrays =
        opts?.priority === ContentLocatorType.Local
            ? [localLocators, remoteLocators]
            : [remoteLocators, localLocators]

    for (const locatorArray of locatorArrays) {
        if (locatorArray.length) {
            return locatorArray[0]
        }
    }

    return null
}

/**
 * Handles splitting up searchable content into indexable terms. Terms are all
 * lowercased.
 */
export const extractContent = (
    content: string,
    { separator = DEFAULT_TERM_SEPARATOR }: { separator?: RegExp },
): string[] =>
    content
        .split(separator)
        .map((word) => word.toLowerCase())
        .filter((term) => term.length)
