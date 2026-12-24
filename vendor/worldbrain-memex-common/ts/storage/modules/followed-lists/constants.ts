import type { StorageModuleCollections } from '@worldbrain/storex-pattern-modules/ts'
import { STORAGE_VERSIONS } from '../../../browser-extension/storage/versions'

export const COLLECTION_NAMES = {
    followedList: 'followedList',
    followedListEntry: 'followedListEntry',
}

export const COLLECTION_DEFINITIONS: StorageModuleCollections = {
    [COLLECTION_NAMES.followedList]: {
        version: STORAGE_VERSIONS[30].version,
        fields: {
            name: { type: 'string' },
            creator: { type: 'string' },
            sharedList: { type: 'string' },
            type: { type: 'string', optional: true },
            platform: { type: 'string', optional: true },
            lastSync: { type: 'timestamp', optional: true },
        },
        indices: [
            {
                pk: true,
                field: 'sharedList',
            },
        ],
        history: [
            {
                version: STORAGE_VERSIONS[27].version,
                fields: {
                    name: { type: 'string' },
                    creator: { type: 'string' },
                    sharedList: { type: 'string' },
                    platform: { type: 'string', optional: true },
                    lastSync: { type: 'timestamp', optional: true },
                },
                indices: [
                    {
                        pk: true,
                        field: 'sharedList',
                    },
                ],
            },
        ],
        backup: false,
        watch: false,
    },
    [COLLECTION_NAMES.followedListEntry]: {
        version: STORAGE_VERSIONS[30].version,
        fields: {
            creator: { type: 'string' },
            entryTitle: { type: 'text' },
            followedList: { type: 'string' },
            sharedListEntry: { type: 'string' },
            normalizedPageUrl: { type: 'string' },
            hasAnnotationsFromOthers: { type: 'boolean' },
            createdWhen: { type: 'timestamp' },
            updatedWhen: { type: 'timestamp' },
        },
        indices: [
            {
                unique: true,
                field: 'sharedListEntry',
            },
            { field: 'normalizedPageUrl' },
            { field: 'followedList' },
        ],
        history: [
            {
                version: STORAGE_VERSIONS[27].version,
                fields: {
                    creator: { type: 'string' },
                    entryTitle: { type: 'text' },
                    followedList: { type: 'string' },
                    normalizedPageUrl: { type: 'string' },
                    hasAnnotationsFromOthers: { type: 'boolean' },
                    createdWhen: { type: 'timestamp' },
                    updatedWhen: { type: 'timestamp' },
                },
                indices: [
                    { field: 'normalizedPageUrl' },
                    { field: 'followedList' },
                ],
            },
        ],
        watch: false,
        backup: false,
    },
}
