import mapValues from 'lodash/mapValues'
import type { CollectionFields } from '@worldbrain/storex/ts/types/collections'
import type { Relationships } from '@worldbrain/storex/ts/types/relationships'
import type { StorageModuleCollections } from '@worldbrain/storex-pattern-modules/ts'
import { STORAGE_VERSIONS } from '../../web-interface/storage/versions'

export const PERSONAL_CLOUD_STORAGE_COLLECTIONS =
    (): StorageModuleCollections => ({
        ...INTERNAL_COLLECTIONS(),
        ...PERSONAL_META_COLLECTIONS(),
        ...PERSONAL_ANNOTATION_COLLECTIONS(),
        ...PERSONAL_EXPORT_COLLECTIONS(),
        ...PERSONAL_SHARING_COLLECTIONS(),
        ...PERSONAL_LIST_COLLECTIONS(),
        ...PERSONAL_CONTENT_COLLECTIONS(),
        ...PERSONAL_TAG_COLLECTIONS(),
        ...PERSONAL_ACTION_QUEUE_COLLECTIONS(),
        ...PERSONAL_SETTING_COLLECTIONS(),
    })

const INTERNAL_COLLECTIONS = (): StorageModuleCollections => ({
    dataUsageEntry: {
        version: STORAGE_VERSIONS[8].date,
        fields: {
            createdWhen: { type: 'timestamp' },
            collection: { type: 'string' },
            objectId: { type: 'string' },
            action: { type: 'int' },
        },
        relationships: [
            { childOf: 'user' },
            { childOf: 'personalDeviceInfo', alias: 'createdByDevice' },
        ],
    },
    personalCloudError: {
        version: STORAGE_VERSIONS[8].date,
        fields: {
            createdWhen: { type: 'timestamp' },
            type: { type: 'int' },
            data: { type: 'string' },
        },
        relationships: [
            { childOf: 'user' },
            { childOf: 'personalDeviceInfo', alias: 'createdByDevice' },
        ],
    },
})

function addCommonalities(
    collections: StorageModuleCollections,
    options?: {
        excludeCreationDevice?: boolean
        excludeUpdatedTimestamp?: boolean
    },
): StorageModuleCollections {
    return mapValues(collections, (collectionDefinition) => {
        const fields: CollectionFields = {
            ...collectionDefinition.fields,
            createdWhen: { type: 'timestamp' },
        }
        if (!options?.excludeUpdatedTimestamp) {
            fields.updatedWhen = { type: 'timestamp' }
        }
        const relationships: Relationships = [
            ...(collectionDefinition.relationships ?? []),
            { childOf: 'user' },
        ]
        if (!options?.excludeCreationDevice) {
            relationships.push({
                // This may be null in case the entry was created from the Web UI
                childOf: 'personalDeviceInfo',
                alias: 'createdByDevice',
            })
        }

        const collections: StorageModuleCollections['collections'] = {
            ...collectionDefinition,
            fields: fields,
            relationships,
            groupBy: [
                { subcollectionName: 'objects', key: 'user' },
                ...(collectionDefinition.groupBy ?? []),
            ],
        }
        return collections
    })
}

export const PERSONAL_META_COLLECTIONS = (): StorageModuleCollections => ({
    ...addCommonalities(
        {
            personalDeviceInfo: {
                version: STORAGE_VERSIONS[8].date,
                fields: {
                    firebaseId: { type: 'string', optional: true },
                    type: { type: 'string' },
                    os: { type: 'string' },
                    browser: { type: 'string', optional: true },
                    product: { type: 'string' },
                    name: { type: 'string', optional: true },
                },
            },
        },
        { excludeCreationDevice: true },
    ),
    ...addCommonalities(
        {
            personalDataChange: {
                version: STORAGE_VERSIONS[8].date,
                fields: {
                    type: { type: 'string' },
                    collection: { type: 'string' },
                    objectId: { type: 'string' },
                    info: { type: 'json', optional: true },
                },
            },
            personalUsageEntry: {
                version: STORAGE_VERSIONS[9].date,
                fields: {
                    collection: { type: 'string' },
                    objectId: { type: 'string' },
                    action: { type: 'int' },
                },
            },
        },
        { excludeUpdatedTimestamp: true },
    ),
    ...addCommonalities(
        {
            personalBlockStats: {
                version: STORAGE_VERSIONS[8].date,
                fields: {
                    usedBlocks: { type: 'int' },
                    lastChange: { type: 'int' },
                },
            },
        },
        { excludeCreationDevice: true, excludeUpdatedTimestamp: true },
    ),
})

export const PERSONAL_SHARING_COLLECTIONS = (): StorageModuleCollections =>
    addCommonalities({
        personalAnnotationPrivacyLevel: {
            version: STORAGE_VERSIONS[8].date,
            fields: {
                localId: { type: 'string' },
                privacyLevel: { type: 'int' },
            },
            relationships: [{ singleChildOf: 'personalAnnotation' }],
        },
        personalAnnotationShare: {
            version: STORAGE_VERSIONS[8].date,
            fields: {
                remoteId: { type: 'string' },
                excludeFromLists: { type: 'boolean' },
            },
            relationships: [{ singleChildOf: 'personalAnnotation' }],
        },
        personalListShare: {
            version: STORAGE_VERSIONS[8].date,
            fields: {
                remoteId: { type: 'string' },
                private: { type: 'boolean', optional: true },
            },
            relationships: [{ singleChildOf: 'personalList' }],
        },
    })
export const PERSONAL_TAG_COLLECTIONS = (): StorageModuleCollections =>
    addCommonalities({
        personalTag: {
            version: STORAGE_VERSIONS[8].date,
            fields: {
                name: { type: 'string' },
            },
        },
        personalTagConnection: {
            version: STORAGE_VERSIONS[8].date,
            fields: {
                collection: { type: 'string' },
                objectId: { type: 'string' },
            },
            relationships: [{ childOf: 'personalTag' }],
        },
    })
export const PERSONAL_LIST_COLLECTIONS = (): StorageModuleCollections =>
    addCommonalities({
        personalList: {
            version: STORAGE_VERSIONS[8].date,
            fields: {
                name: { type: 'text' },
                type: { type: 'string', optional: true },
                localId: { type: 'string' },
                isDeletable: { type: 'boolean' },
                isNestable: { type: 'boolean' },
            },
        },
        personalListDescription: {
            version: STORAGE_VERSIONS[8].date,
            fields: {
                description: { type: 'text' },
            },
            relationships: [{ singleChildOf: 'personalList' }],
        },
        personalListEntry: {
            version: STORAGE_VERSIONS[8].date,
            fields: {},
            relationships: [
                { childOf: 'personalList' },
                { childOf: 'personalContentMetadata' },
            ],
        },
        personalListEntryDescription: {
            version: STORAGE_VERSIONS[8].date,
            fields: {
                description: { type: 'text' },
            },
            relationships: [{ singleChildOf: 'personalListEntry' }],
        },
        personalAnnotationListEntry: {
            version: STORAGE_VERSIONS[11].date,
            fields: {},
            relationships: [
                { childOf: 'personalList' },
                { childOf: 'personalAnnotation' },
            ],
        },
        personalFollowedList: {
            version: STORAGE_VERSIONS[14].date,
            fields: {
                name: { type: 'string' },
                type: { type: 'string', optional: true },
                creator: { type: 'string' },
                sharedList: { type: 'string' },
            },
        },
        personalListTree: {
            version: STORAGE_VERSIONS[20].date,
            fields: {
                /** A materialized path, containing IDs of all ancestors of this tree delimited by comma in order from oldest to youngest. e.g., "a,b,c" */
                path: { type: 'string' },
                order: { type: 'int' },
                localId: { type: 'int' },
                localListId: { type: 'int' },
                localPath: { type: 'string' },
                localParentListId: { type: 'int' },
                localLinkTarget: { type: 'int' },
            },
            relationships: [
                /** Set to `null` in the case of a linked list. */
                { singleChildOf: 'personalList' },
                /** Set to `null` in the case of a normal list. */
                { childOf: 'personalList', alias: 'linkTarget' },
                { childOf: 'personalList', alias: 'parentListId' },
            ],
        },
    })

export const PERSONAL_CONTENT_COLLECTIONS = (): StorageModuleCollections =>
    addCommonalities({
        personalContentMetadata: {
            version: STORAGE_VERSIONS[21].date,
            fields: {
                // NOTE: We don't have a 'type' field for a piece of content, like 'video' or 'audio'
                // instead preferring to deduce that from the formats of the locators attached to it.
                // Display and interaction in the UI will depend more on the formats.

                // This is what we consider the 'home' of the content, which we display regardless
                // of the different ways it might have been accessed (locators).
                canonicalUrl: { type: 'string' },

                title: { type: 'string', optional: true },
                lang: { type: 'string', optional: true },
                description: { type: 'string', optional: true },
                doi: { type: 'string', optional: true },
                /** Corresponds to the title field on local `pageMetadata` docs */
                metadataTitle: { type: 'string', optional: true },
                annotation: { type: 'string', optional: true },
                sourceName: { type: 'string', optional: true },
                journalName: { type: 'string', optional: true },
                journalPage: { type: 'string', optional: true },
                journalIssue: { type: 'string', optional: true },
                journalVolume: { type: 'string', optional: true },
                previewImageUrl: { type: 'string', optional: true },
                releaseDate: { type: 'timestamp', optional: true },
                accessDate: { type: 'timestamp', optional: true },
            },
        },
        personalContentLocator: {
            version: STORAGE_VERSIONS[19].date,
            fields: {
                locationType: { type: 'string' },
                location: { type: 'string' },
                format: { type: 'string' },
                originalLocation: { type: 'string' },
                locationScheme: { type: 'string' },
                primary: { type: 'boolean' },
                valid: { type: 'boolean' },
                version: { type: 'timestamp' },
                localId: { type: 'string', optional: true },
                status: { type: 'string', optional: true },
                fingerprintScheme: { type: 'string', optional: true },
                fingerprint: { type: 'string', optional: true },
                lastVisited: { type: 'timestamp', optional: true },
                contentSize: { type: 'int', optional: true }, // in bytes
            },
            relationships: [{ childOf: 'personalContentMetadata' }],
        },
        personalContentEntity: {
            version: STORAGE_VERSIONS[21].date,
            fields: {
                order: { type: 'int' },
                name: { type: 'string' },
                isPrimary: { type: 'boolean' },
                additionalName: { type: 'string', optional: true },
            },
            relationships: [{ childOf: 'personalContentMetadata' }],
        },
        personalContentRead: {
            version: STORAGE_VERSIONS[8].date,
            fields: {
                readWhen: { type: 'timestamp' },
                readDuration: { type: 'int', optional: true },
                scrollMaxPercentage: { type: 'float', optional: true },
                scrollEndPercentage: { type: 'float', optional: true },
                scrollMaxPixel: { type: 'int', optional: true },
                scrollEndPixel: { type: 'int', optional: true },
                pageTotal: { type: 'int', optional: true },
                pageEnd: { type: 'int', optional: true },
                pageMax: { type: 'int', optional: true },
            },
            relationships: [
                { childOf: 'personalContentMetadata' },
                { childOf: 'personalContentLocator' },
            ],
        },
        personalBookmark: {
            version: STORAGE_VERSIONS[8].date,
            fields: {},
            relationships: [{ singleChildOf: 'personalContentMetadata' }],
        },
    })
export const PERSONAL_ANNOTATION_COLLECTIONS = (): StorageModuleCollections =>
    addCommonalities({
        personalAnnotation: {
            version: STORAGE_VERSIONS[8].date,
            fields: {
                localId: { type: 'string' },
                body: { type: 'text', optional: true },
                comment: { type: 'text', optional: true },
            },
            relationships: [{ childOf: 'personalContentMetadata' }],
        },
        personalAnnotationSelector: {
            version: STORAGE_VERSIONS[8].date,
            fields: {
                selector: { type: 'json' },
            },
            relationships: [{ singleChildOf: 'personalAnnotation' }],
        },
    })
export const PERSONAL_EXPORT_COLLECTIONS = (): StorageModuleCollections =>
    addCommonalities({
        personalTextTemplate: {
            version: STORAGE_VERSIONS[8].date,
            fields: {
                localId: { type: 'string' },
                title: { type: 'string' },
                code: { type: 'string' },
                order: { type: 'int', optional: true },
                isFavourite: { type: 'boolean' },
                outputFormat: { type: 'string', optional: true },
            },
        },
    })
export const PERSONAL_ACTION_QUEUE_COLLECTIONS = (): StorageModuleCollections =>
    addCommonalities(
        {
            personalReadwiseAction: {
                version: STORAGE_VERSIONS[8].date,
                fields: {},
                relationships: [{ singleChildOf: 'personalAnnotation' }],
            },
            personalTwitterAction: {
                version: STORAGE_VERSIONS[12].date,
                fields: {},
                relationships: [{ singleChildOf: 'personalContentMetadata' }],
            },
            personalPageTextFetchAction: {
                version: STORAGE_VERSIONS[15].date,
                fields: {},
                relationships: [{ singleChildOf: 'personalContentMetadata' }],
            },
        },
        { excludeCreationDevice: true },
    )
export const PERSONAL_SETTING_COLLECTIONS = (): StorageModuleCollections =>
    addCommonalities({
        personalMemexSetting: {
            version: STORAGE_VERSIONS[8].date,
            fields: {
                name: { type: 'string' },
                value: { type: 'json' },
            },
        },
    })
