import type { StorageModuleCollections } from '@worldbrain/storex-pattern-modules/ts'
import { STORAGE_VERSIONS } from '../../../browser-extension/storage/versions'

export const SPECIAL_LIST_NAMES = {
    INBOX: 'Inbox',
    MOBILE: 'Saved from Mobile',
    FEED: 'Notifications',
}

export const SPECIAL_LIST_IDS = {
    INBOX: 20201014,
    MOBILE: 20201015,
    FEED: 20201016,
}

export const COLLECTION_NAMES = {
    list: 'customLists',
    listEntry: 'pageListEntries',
    listTrees: 'customListTrees',
    listDescription: 'customListDescriptions',
    listEntryDescription: 'pageListEntryDescriptions',
}

export const COLLECTION_DEFINITIONS: StorageModuleCollections = {
    [COLLECTION_NAMES.list]: {
        version: STORAGE_VERSIONS[28].version,
        fields: {
            id: { type: 'int' },
            type: { type: 'string', optional: true },
            name: { type: 'string' },
            searchableName: { type: 'text', optional: true },
            isDeletable: { type: 'boolean', optional: true },
            isNestable: { type: 'boolean', optional: true },
            createdAt: { type: 'datetime' },
            // Set while changes to its pages are wanted: { lookFor?: string }
            watch: { type: 'json', optional: true },
        },
        indices: [
            { field: 'id', pk: true },
            { field: 'name' },
            { field: 'searchableName', fullTextIndexName: 'nameTerms' },
            { field: 'isDeletable' },
            { field: 'isNestable' },
            { field: 'createdAt' },
        ],
        history: [
            {
                version: new Date('2020-10-18'),
                fields: {
                    id: { type: 'int' },
                    name: { type: 'string' },
                    searchableName: { type: 'text', optional: true },
                    isDeletable: { type: 'boolean', optional: true },
                    isNestable: { type: 'boolean', optional: true },
                    createdAt: { type: 'datetime' },
                },
                indices: [
                    { field: 'id', pk: true },
                    { field: 'name' },
                    { field: 'searchableName', fullTextIndexName: 'nameTerms' },
                    { field: 'isDeletable' },
                    { field: 'isNestable' },
                    { field: 'createdAt' },
                ],
            },
            {
                version: new Date('2019-09-13'),
                fields: {
                    id: { type: 'int' },
                    name: { type: 'string' },
                    isDeletable: { type: 'boolean', optional: true },
                    isNestable: { type: 'boolean', optional: true },
                    createdAt: { type: 'datetime' },
                },
                indices: [
                    { field: 'id', pk: true },
                    { field: 'name' },
                    { field: 'isDeletable' },
                    { field: 'isNestable' },
                    { field: 'createdAt' },
                ],
            },
            {
                version: new Date('2018-07-12'),
                fields: {
                    id: { type: 'int' },
                    name: { type: 'string' },
                    isDeletable: { type: 'boolean', optional: true },
                    isNestable: { type: 'boolean', optional: true },
                    createdAt: { type: 'datetime' },
                },
                indices: [
                    { field: 'id', pk: true },
                    { field: 'name', unique: true },
                    { field: 'isDeletable' },
                    { field: 'isNestable' },
                    { field: 'createdAt' },
                ],
            },
            {
                version: new Date('2019-08-21'),
                fields: {
                    id: { type: 'int' },
                    name: { type: 'string' },
                    isDeletable: { type: 'boolean', optional: true },
                    isNestable: { type: 'boolean', optional: true },
                    createdAt: { type: 'datetime' },
                    updatedAt: { type: 'datetime', optional: true },
                },
                indices: [
                    { field: 'id', pk: true },
                    { field: 'name', unique: true },
                    { field: 'isDeletable' },
                    { field: 'isNestable' },
                    { field: 'createdAt' },
                ],
            },
            {
                version: new Date('2019-08-29'),
                fields: {
                    id: { type: 'int' },
                    name: { type: 'string' },
                    isDeletable: { type: 'boolean', optional: true },
                    isNestable: { type: 'boolean', optional: true },
                    createdAt: { type: 'datetime' },
                },
                indices: [
                    { field: 'id', pk: true },
                    { field: 'name', unique: true },
                    { field: 'isDeletable' },
                    { field: 'isNestable' },
                    { field: 'createdAt' },
                ],
            },
        ],
    },
    [COLLECTION_NAMES.listEntry]: {
        version: STORAGE_VERSIONS[39].version,
        fields: {
            listId: { type: 'int' },
            pageUrl: { type: 'string' },
            fullUrl: { type: 'string' },
            createdAt: { type: 'datetime' },
        },
        indices: [
            { field: ['listId', 'pageUrl'], pk: true },
            { field: 'listId' },
            { field: 'pageUrl' },
            { field: 'createdAt' },
        ],
        history: [
            {
                version: new Date('2018-07-12'),
                fields: {
                    listId: { type: 'int' },
                    pageUrl: { type: 'string' },
                    fullUrl: { type: 'string' },
                    createdAt: { type: 'datetime' },
                },
                indices: [
                    { field: ['listId', 'pageUrl'], pk: true },
                    { field: 'listId' },
                    { field: 'pageUrl' },
                ],
            },
        ],
    },
    [COLLECTION_NAMES.listDescription]: {
        version: new Date(STORAGE_VERSIONS[20].version),
        fields: {
            listId: { type: 'int' },
            description: { type: 'text' },
        },
        indices: [{ field: 'listId', pk: true }],
    },
    [COLLECTION_NAMES.listEntryDescription]: {
        version: new Date(STORAGE_VERSIONS[20].version),
        fields: {
            listId: { type: 'int' },
            pageUrl: { type: 'string' },
            description: { type: 'text' },
        },
        indices: [{ field: ['listId', 'pageUrl'], pk: true }],
    },
    [COLLECTION_NAMES.listTrees]: {
        version: new Date(STORAGE_VERSIONS[36].version),
        fields: {
            /** Set to `null` in the case of a linked list. */
            listId: { type: 'int', optional: null },
            /** Set to `null` in the case of a normal list. */
            linkTarget: { type: 'int', optional: true },
            /** A materialized path, containing IDs of all ancestors of this tree delimited by comma in order from oldest to youngest. e.g., "a,b,c" */
            path: { type: 'string', optional: true },
            parentListId: { type: 'int', optional: true },
            order: { type: 'int' },
            createdWhen: { type: 'timestamp' },
            updatedWhen: { type: 'timestamp' },
        },
        indices: [
            { field: 'listId' },
            { field: 'path' },
            { field: 'parentListId' },
            { field: 'order' },
        ],
    },
}
