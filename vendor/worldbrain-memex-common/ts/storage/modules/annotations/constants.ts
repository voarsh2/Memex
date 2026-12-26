import type { StorageModuleCollections } from '@worldbrain/storex-pattern-modules/ts'
import { STORAGE_VERSIONS } from '../../../browser-extension/storage/versions'

export const COLLECTION_NAMES = {
    annotation: 'annotations',
    listEntry: 'annotListEntries',
    bookmark: 'annotBookmarks',
}

export const COLLECTION_DEFINITIONS: StorageModuleCollections = {
    [COLLECTION_NAMES.annotation]: {
        version: STORAGE_VERSIONS[41].version,
        fields: {
            pageTitle: { type: 'text', optional: true },
            pageUrl: { type: 'string' },
            body: { type: 'text', optional: true },
            comment: { type: 'text', optional: true },
            selector: { type: 'json', optional: true },
            color: { type: 'string', optional: true },
            createdWhen: { type: 'datetime' },
            lastEdited: { type: 'datetime' },
            url: { type: 'string' },
            // The copy of the page this was made on
            pageVersionId: { type: 'string', optional: true },
        },
        indices: [
            { field: 'url', pk: true },
            { field: 'pageUrl' },
            { field: 'pageTitle' },
            { field: 'body' },
            { field: 'createdWhen' },
            { field: 'lastEdited' },
            { field: 'comment' },
            { field: 'color' },
        ],
        history: [
            {
                version: new Date('2018-08-26'),
                fields: {
                    pageTitle: { type: 'text' },
                    pageUrl: { type: 'string' },
                    body: { type: 'text', optional: true },
                    comment: { type: 'text', optional: true },
                    selector: { type: 'json', optional: true },
                    createdWhen: { type: 'datetime' },
                    lastEdited: { type: 'datetime' },
                    url: { type: 'string' },
                },
                indices: [
                    { field: 'url', pk: true },
                    { field: 'pageTitle' },
                    { field: 'body' },
                    { field: 'createdWhen' },
                    { field: 'comment' },
                ],
            },
            {
                version: new Date('2019-02-19'),
                fields: {
                    pageTitle: { type: 'text', optional: true },
                    pageUrl: { type: 'string' },
                    body: { type: 'text', optional: true },
                    comment: { type: 'text', optional: true },
                    selector: { type: 'json', optional: true },
                    createdWhen: { type: 'datetime' },
                    lastEdited: { type: 'datetime' },
                    url: { type: 'string' },
                },
                indices: [
                    { field: 'url', pk: true },
                    { field: 'pageUrl' },
                    { field: 'pageTitle' },
                    { field: 'body' },
                    { field: 'createdWhen' },
                    { field: 'lastEdited' },
                    { field: 'comment' },
                ],
            },
            {
                version: STORAGE_VERSIONS[33].version,
                fields: {
                    pageTitle: { type: 'text', optional: true },
                    pageUrl: { type: 'string' },
                    body: { type: 'text', optional: true },
                    comment: { type: 'text', optional: true },
                    selector: { type: 'json', optional: true },
                    color: { type: 'string', optional: true },
                    createdWhen: { type: 'datetime' },
                    lastEdited: { type: 'datetime' },
                    url: { type: 'string' },
                },
                indices: [
                    { field: 'url', pk: true },
                    { field: 'pageUrl' },
                    { field: 'pageTitle' },
                    { field: 'body' },
                    { field: 'createdWhen' },
                    { field: 'lastEdited' },
                    { field: 'comment' },
                    { field: 'color' },
                ],
            },
        ],
    },
    [COLLECTION_NAMES.bookmark]: {
        version: new Date('2019-01-05'),
        fields: {
            url: { type: 'string' },
            createdAt: { type: 'datetime' },
        },
        indices: [{ field: 'url', pk: true }, { field: 'createdAt' }],
    },
    [COLLECTION_NAMES.listEntry]: {
        version: STORAGE_VERSIONS[39].version,
        fields: {
            listId: { type: 'int' },
            url: { type: 'string' },
            createdAt: { type: 'datetime' },
        },
        indices: [
            { field: ['listId', 'url'], pk: true },
            { field: 'listId' },
            { field: 'url' },
            { field: 'createdAt' },
        ],
        history: [
            {
                version: new Date('2019-01-04'),
                fields: {
                    listId: { type: 'int' },
                    url: { type: 'string' },
                    createdAt: { type: 'datetime' },
                },
                indices: [
                    { field: ['listId', 'url'], pk: true },
                    { field: 'listId' },
                    { field: 'url' },
                ],
            },
        ],
    },
}
