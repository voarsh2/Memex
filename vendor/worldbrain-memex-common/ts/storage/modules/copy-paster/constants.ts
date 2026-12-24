import type { StorageModuleCollections } from '@worldbrain/storex-pattern-modules/ts'
import { STORAGE_VERSIONS } from '../../../browser-extension/storage/versions'

export const COLLECTION_NAMES = {
    templates: 'templates',
}

export const COLLECTION_DEFINITIONS: StorageModuleCollections = {
    [COLLECTION_NAMES.templates]: {
        version: STORAGE_VERSIONS[37].version,
        fields: {
            id: { type: 'int' },
            title: { type: 'string' },
            code: { type: 'string' },
            order: { type: 'int', optional: true },
            isFavourite: { type: 'boolean' },
            outputFormat: { type: 'string', optional: true },
        },
        indices: [
            { field: 'id', pk: true },
            { field: 'title' },
            { field: 'code' },
            { field: 'isFavourite' },
        ],
        history: [
            {
                version: STORAGE_VERSIONS[29].version,
                fields: {
                    id: { type: 'int' },
                    title: { type: 'string' },
                    code: { type: 'string' },
                    isFavourite: { type: 'boolean' },
                    outputFormat: { type: 'string', optional: true },
                },
                indices: [
                    { field: 'id', pk: true },
                    { field: 'title' },
                    { field: 'code' },
                    { field: 'isFavourite' },
                ],
            },
            {
                version: STORAGE_VERSIONS[19].version,
                fields: {
                    id: { type: 'int' },
                    title: { type: 'string' },
                    code: { type: 'string' },
                    isFavourite: { type: 'boolean' },
                },
                indices: [
                    { field: 'id', pk: true },
                    { field: 'title' },
                    { field: 'code' },
                    { field: 'isFavourite' },
                ],
            },
        ],
    },
}
