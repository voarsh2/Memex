/**
 * What of a local record goes to the server, and under which key.
 * See docs/backend-design.md.
 */
import { SYNCED_SETTING_KEYS } from '../synced-settings/constants'

/** A record announcing that a file is available in the media bucket. */
export const MEDIA_COLLECTION = ':media'
export type MediaRecordKey = [kind: string, id: string]
export interface MediaRecordData {
    path: string
    capturedAt?: number
}

/** Lists followed, which each device reads from the shared lists themselves */
const NOT_UPLOADED = new Set(['followedList'])

/** An allow-list, as the settings table can hold secrets such as API keys */
const UPLOADED_SETTINGS = new Set([
    SYNCED_SETTING_KEYS.ReadwiseOnlyHighlights,
    SYNCED_SETTING_KEYS.highlightColorSettings,
    // The AI model chosen, so the web app uses it too. Not the key or address
    'openAI.selectedModel',
])

/**
 * These collections are keyed locally by a counter which starts at 1 on every
 * device, so the server needs a key made from their content.
 */
const CONTENT_KEYS: { [collection: string]: string[] } = {
    pageMetadata: ['normalizedPageUrl'],
    pageEntities: ['normalizedPageUrl', 'order'],
    locators: ['normalizedUrl', 'location'],
    annotationPrivacyLevels: ['annotation'],
    customListTrees: ['listId'],
    // Uploaded for the ID it gives a page link, which the link already has
    followedListEntry: ['followedList', 'normalizedPageUrl'],
}

export const contentKeyFields = (collection: string) => CONTENT_KEYS[collection]

export const hasContentKey = (collection: string) => collection in CONTENT_KEYS

export const contentKey = (collection: string, record: any) =>
    CONTENT_KEYS[collection].map((field) => clean(record[field]) ?? null)

/** The field or fields of a collection's primary key */
export function primaryKey(
    registry: { collections: { [name: string]: any } },
    collection: string,
) {
    const index = registry.collections[collection].pkIndex
    const isCompound = Array.isArray(index)
    const fields: string[] = (isCompound ? index : [index]).map(
        (field) => field.relationship ?? field,
    )
    return { fields, isCompound }
}

const SEARCH_INDEX_FIELD = /^(terms|titleTerms|urlTerms|nameTerms)$|^_.*_terms$/

/**
 * Makes a value safe to send: dates become milliseconds (which the download
 * path already turns back into dates), binary data is dropped, and so are NUL
 * characters, which Postgres refuses.
 */
export function clean(value: any): any {
    if (typeof value === 'string') {
        return value.replace(/\u0000/g, '')
    }
    if (value === null || ['number', 'boolean'].includes(typeof value)) {
        return value
    }
    if (value instanceof Date) {
        return value.getTime()
    }
    if (Array.isArray(value)) {
        return value.map((item) => clean(item) ?? null)
    }
    if (
        typeof value !== 'object' ||
        ArrayBuffer.isView(value) ||
        Object.prototype.toString.call(value) === '[object ArrayBuffer]' ||
        Object.prototype.toString.call(value) === '[object Blob]'
    ) {
        return undefined
    }
    const result: any = {}
    for (const [key, item] of Object.entries(value)) {
        const cleaned = clean(item)
        if (cleaned !== undefined) {
            result[clean(key)] = cleaned
        }
    }
    return result
}

export function isUploaded(collection: string, key: any): boolean {
    if (NOT_UPLOADED.has(collection)) {
        return false
    }
    return collection !== 'settings' || UPLOADED_SETTINGS.has(key)
}

export function uploadedRecord(collection: string, record: any) {
    const result = clean(record)
    for (const field of Object.keys(result)) {
        if (SEARCH_INDEX_FIELD.test(field)) {
            delete result[field]
        }
    }
    if (collection === 'pages') {
        // Page text is uploaded on its own; screenshots not at all
        delete result.text
        delete result.screenshot
    }
    return result
}
