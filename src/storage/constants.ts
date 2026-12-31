import { CLOUD_SYNCED_COLLECTIONS } from 'src/personal-cloud/background/constants'
export { PERSISTENT_STORAGE_DB_NAME } from './database-constants'

export { STORAGE_VERSIONS } from '@worldbrain/memex-common/ts/browser-extension/storage/versions'

export const PERSISTENT_STORAGE_VERSIONS = {
    0: { version: new Date('2021-06-24') },
    1: { version: new Date('2026-12-25') }, // page versions
    2: { version: new Date('2026-12-29') }, // words of page versions
    3: { version: new Date('2026-12-30') }, // original uploaded PDFs
    4: { version: new Date('2026-12-30T00:00:01Z') }, // PDF capture dates
}

export const PERSISTENT_STORAGE_COLLECTIONS = {
    docContent: 'docContent',
    pageVersions: 'pageVersions',
    pdfFiles: 'pdfFiles',
} as const

export const WATCHED_COLLECTIONS = [...CLOUD_SYNCED_COLLECTIONS]
