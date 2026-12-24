import type { StorageModuleCollections } from '@worldbrain/storex-pattern-modules/ts'
import { STORAGE_VERSIONS } from '../../web-interface/storage/versions'

export const CONTENT_SHARING_STORAGE_COLLECTIONS =
    (): StorageModuleCollections => ({
        sharedList: {
            version: STORAGE_VERSIONS[0].date,
            fields: {
                createdWhen: { type: 'timestamp' },
                updatedWhen: { type: 'timestamp' },
                type: { type: 'string', optional: true },
                title: { type: 'string' },
                description: { type: 'string', optional: true },
                platform: { type: 'string', optional: true },
                private: { type: 'boolean', optional: true },
            },
            relationships: [{ alias: 'creator', childOf: 'user' }],
        },
        sharedListCreatorInfo: {
            version: STORAGE_VERSIONS[0].date,
            fields: {
                localListId: { type: 'timestamp' },
            },
            relationships: [
                { childOf: 'sharedList' },
                { alias: 'creator', childOf: 'user' },
            ],
            groupBy: [{ key: 'creator', subcollectionName: 'lists' }],
        },
        sharedContentFingerprint: {
            version: STORAGE_VERSIONS[10].date,
            fields: {
                normalizedUrl: { type: 'string' },
                fingerprintScheme: { type: 'string' },
                fingerprint: { type: 'string' },
            },
            relationships: [
                { childOf: 'sharedList' },
                { alias: 'creator', childOf: 'user' },
            ],
        },
        sharedContentLocator: {
            version: STORAGE_VERSIONS[10].date,
            fields: {
                normalizedUrl: { type: 'string' },
                originalUrl: { type: 'string' },
                location: { type: 'string', optional: true },
                locationScheme: { type: 'string' },
            },
            relationships: [
                { childOf: 'sharedList' },
                { alias: 'creator', childOf: 'user' },
            ],
        },
        sharedListEntry: {
            version: STORAGE_VERSIONS[0].date,
            fields: {
                createdWhen: { type: 'timestamp' },
                updatedWhen: { type: 'timestamp' },
                entryTitle: { type: 'string', optional: true },
                normalizedUrl: { type: 'string' },
                originalUrl: { type: 'string' },
            },
            relationships: [
                { childOf: 'sharedList' },
                { alias: 'creator', childOf: 'user' },
            ],
        },
        sharedListRole: {
            version: STORAGE_VERSIONS[7].date,
            fields: {
                createdWhen: { type: 'timestamp' },
                updatedWhen: { type: 'timestamp' },
                roleID: { type: 'int' },
            },
            relationships: [{ childOf: 'sharedList' }, { childOf: 'user' }],
            groupBy: [{ subcollectionName: 'users', key: 'sharedList' }],
            indices: [{ field: { relationship: 'user' }, pk: true }],
        },
        sharedListRoleByUser: {
            version: STORAGE_VERSIONS[7].date,
            fields: {
                createdWhen: { type: 'timestamp' },
                updatedWhen: { type: 'timestamp' },
                roleID: { type: 'int' },
            },
            relationships: [{ childOf: 'sharedList' }, { childOf: 'user' }],
            groupBy: [{ subcollectionName: 'lists', key: 'user' }],
            indices: [{ field: { relationship: 'sharedList' }, pk: true }],
        },
        sharedListKey: {
            version: STORAGE_VERSIONS[7].date,
            fields: {
                createdWhen: { type: 'timestamp' },
                updatedWhen: { type: 'timestamp' },
                expiresWhen: { type: 'timestamp', optional: true },
                singleUse: { type: 'boolean', optional: true },
                disabled: { type: 'boolean', optional: true },
                roleID: { type: 'int' },
            },
            relationships: [{ childOf: 'sharedList' }],
            groupBy: [{ subcollectionName: 'keys', key: 'sharedList' }],
        },
        sharedPageInfo: {
            version: STORAGE_VERSIONS[2].date,
            fields: {
                createdWhen: { type: 'timestamp' },
                updatedWhen: { type: 'timestamp' },
                normalizedUrl: { type: 'string' },
                originalUrl: { type: 'string' },
                fullTitle: { type: 'string', optional: true },
            },
            relationships: [{ alias: 'creator', childOf: 'user' }],
        },
        sharedAnnotation: {
            version: STORAGE_VERSIONS[1].date,
            fields: {
                normalizedPageUrl: { type: 'string' },
                createdWhen: { type: 'timestamp' },
                uploadedWhen: { type: 'timestamp' },
                updatedWhen: { type: 'timestamp' },
                body: { type: 'string', optional: true },
                comment: { type: 'string', optional: true },
                selector: { type: 'string', optional: true },
            },
            relationships: [{ alias: 'creator', childOf: 'user' }],
        },
        sharedAnnotationListEntry: {
            version: STORAGE_VERSIONS[1].date,
            fields: {
                createdWhen: { type: 'timestamp' },
                uploadedWhen: { type: 'timestamp' },
                updatedWhen: { type: 'timestamp' },
                normalizedPageUrl: { type: 'string' },
            },
            relationships: [
                { alias: 'creator', childOf: 'user' },
                { connects: ['sharedList', 'sharedAnnotation'] },
            ],
        },
        sharedListEmailInvite: {
            version: STORAGE_VERSIONS[16].date,
            fields: {
                email: { type: 'string' },
                createdWhen: { type: 'timestamp' },
                user: { type: 'foreign-key', optional: true },
                acceptedWhen: { type: 'timestamp', optional: true },
            },
            relationships: [
                { childOf: 'sharedList' },
                { singleChildOf: 'sharedListKey' },
            ],
            indices: [{ field: 'email' }],
        },
        sharedListDeleteAction: {
            version: STORAGE_VERSIONS[17].date,
            fields: {
                listMemberIdsConcat: { type: 'string' },
            },
            relationships: [{ childOf: 'sharedList' }],
        },
        sharedListTree: {
            version: STORAGE_VERSIONS[20].date,
            fields: {
                /** A materialized path, containing IDs of all ancestors of this tree delimited by comma in order from oldest to youngest. e.g., "a,b,c" */
                path: { type: 'string', optional: true },
                order: { type: 'int' },
                createdWhen: { type: 'timestamp' },
                updatedWhen: { type: 'timestamp' },
            },
            relationships: [
                /** Set to `null` in the case of a linked list. */
                { singleChildOf: 'sharedList' },
                /** Set to `null` in the case of a normal list. */
                { childOf: 'sharedList', alias: 'linkTarget' },
                { childOf: 'sharedList', alias: 'parentListId' },
                { childOf: 'user', alias: 'creator' },
            ],
        },
    })
