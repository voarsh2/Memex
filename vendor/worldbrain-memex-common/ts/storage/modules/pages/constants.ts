import type { StorageModuleCollections } from '@worldbrain/storex-pattern-modules/ts'
import { STORAGE_VERSIONS } from '../../../browser-extension/storage/versions'

export const COLLECTION_NAMES = {
    page: 'pages',
    visit: 'visits',
    favIcon: 'favIcons',
    bookmark: 'bookmarks',
    locator: 'locators',
    pageEntity: 'pageEntities',
    pageMetadata: 'pageMetadata',
}

export const COLLECTION_DEFINITIONS: StorageModuleCollections = {
    [COLLECTION_NAMES.page]: {
        version: STORAGE_VERSIONS[0].version,
        fields: {
            url: { type: 'string' },
            fullUrl: { type: 'text' },
            domain: { type: 'string' },
            hostname: { type: 'string' },
            fullTitle: { type: 'text', optional: true },
            text: { type: 'text', optional: true },
            screenshot: { type: 'blob', optional: true },
            lang: { type: 'string', optional: true },
            canonicalUrl: { type: 'string', optional: true },
            description: { type: 'text', optional: true },
            // Set while its changes are wanted: { lookFor?: string }
            watch: { type: 'json', optional: true },
            // Dates found on the page which its reader said are not events
            dismissedDates: { type: 'json', optional: true },
            // The notes which keeping such a date created
            keptDateNotes: { type: 'json', optional: true },
        },
        indices: [
            { field: 'url', pk: true },
            { field: 'text', fullTextIndexName: 'terms' },
            { field: 'fullTitle', fullTextIndexName: 'titleTerms' },
            { field: 'fullUrl', fullTextIndexName: 'urlTerms' },
            { field: 'domain' },
            { field: 'hostname' },
        ],
    },
    [COLLECTION_NAMES.pageMetadata]: {
        version: STORAGE_VERSIONS[38].version,
        fields: {
            doi: { type: 'string', optional: true },
            annotation: { type: 'string', optional: true },
            title: { type: 'string', optional: true },
            sourceName: { type: 'string', optional: true },
            journalName: { type: 'string', optional: true },
            journalPage: { type: 'string', optional: true },
            journalIssue: { type: 'string', optional: true },
            journalVolume: { type: 'string', optional: true },
            previewImageUrl: { type: 'string', optional: true },
            releaseDate: { type: 'timestamp', optional: true },
            description: { type: 'string', optional: true },
            accessDate: { type: 'timestamp' },
        },
        indices: [{ field: { relationship: 'normalizedPageUrl' } }],
        relationships: [
            {
                singleChildOf: COLLECTION_NAMES.page,
                fieldName: 'normalizedPageUrl',
                alias: 'normalizedPageUrl',
            },
        ],
    },
    [COLLECTION_NAMES.pageEntity]: {
        version: STORAGE_VERSIONS[38].version,
        fields: {
            order: { type: 'int' },
            name: { type: 'string' },
            isPrimary: { type: 'boolean' },
            additionalName: { type: 'string', optional: true },
        },
        indices: [
            { field: 'name' },
            { field: 'order' },
            { field: { relationship: 'normalizedPageUrl' } },
        ],
        relationships: [
            {
                childOf: COLLECTION_NAMES.page,
                alias: 'normalizedPageUrl',
                fieldName: 'normalizedPageUrl',
            },
        ],
    },
    [COLLECTION_NAMES.visit]: {
        version: STORAGE_VERSIONS[0].version,
        fields: {
            url: { type: 'string' },
            time: { type: 'timestamp' },
            duration: { type: 'int', optional: true },
            scrollMaxPerc: { type: 'float', optional: true },
            scrollMaxPx: { type: 'float', optional: true },
            scrollPerc: { type: 'float', optional: true },
            scrollPx: { type: 'float', optional: true },
        },
        indices: [{ field: ['time', 'url'], pk: true }, { field: 'url' }],
    },
    [COLLECTION_NAMES.bookmark]: {
        version: STORAGE_VERSIONS[0].version,
        fields: {
            url: { type: 'string' },
            time: { type: 'timestamp' },
        },
        indices: [{ field: 'url', pk: true }, { field: 'time' }],
    },
    [COLLECTION_NAMES.favIcon]: {
        version: STORAGE_VERSIONS[0].version,
        fields: {
            hostname: { type: 'string' },
            favIcon: { type: 'blob' },
        },
        indices: [{ field: 'hostname', pk: true }],
    },
    [COLLECTION_NAMES.locator]: {
        version: STORAGE_VERSIONS[34].version,
        fields: {
            normalizedUrl: { type: 'string' },
            locationType: { type: 'string' },
            location: { type: 'string' },
            format: { type: 'string' },
            originalLocation: { type: 'string' },
            locationScheme: { type: 'string' },
            primary: { type: 'boolean' },
            valid: { type: 'boolean' },
            version: { type: 'timestamp' },
            status: { type: 'string', optional: true },
            deviceId: { type: 'string', optional: true },
            fingerprintScheme: { type: 'string', optional: true },
            fingerprint: { type: 'string', optional: true },
            lastVisited: { type: 'timestamp', optional: true },
            contentSize: { type: 'int', optional: true }, // in bytes
        },
        indices: [{ field: 'normalizedUrl' }, { field: 'fingerprint' }],
        history: [
            {
                version: STORAGE_VERSIONS[26].version,
                fields: {
                    normalizedUrl: { type: 'string' },
                    locationType: { type: 'string' },
                    location: { type: 'string' },
                    format: { type: 'string' },
                    originalLocation: { type: 'string' },
                    locationScheme: { type: 'string' },
                    primary: { type: 'boolean' },
                    valid: { type: 'boolean' },
                    version: { type: 'timestamp' },
                    deviceId: { type: 'string', optional: true },
                    fingerprintScheme: { type: 'string', optional: true },
                    fingerprint: { type: 'string', optional: true },
                    lastVisited: { type: 'timestamp', optional: true },
                    contentSize: { type: 'int', optional: true }, // in bytes
                },
                indices: [{ field: 'normalizedUrl' }, { field: 'fingerprint' }],
            },
        ],
    },
}
