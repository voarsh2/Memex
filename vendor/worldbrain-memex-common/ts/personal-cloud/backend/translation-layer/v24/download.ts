import type {
    PersonalDataChange,
    PersonalContentLocator,
    PersonalContentMetadata,
    PersonalContentRead,
    PersonalTagConnection,
    PersonalAnnotation,
    PersonalAnnotationSelector,
    PersonalTextTemplate,
    PersonalList,
    PersonalListEntry,
    PersonalAnnotationPrivacyLevel,
    PersonalListShare,
    PersonalAnnotationShare,
    PersonalBookmark,
    PersonalMemexSetting,
    PersonalAnnotationListEntry,
    PersonalListDescription,
    PersonalFollowedList,
    PersonalListTree,
    PersonalContentEntity,
} from '../../../../web-interface/types/storex-generated/personal-cloud'
import {
    DataChangeType,
    ContentLocatorFormat,
} from '../../../../personal-cloud/storage/types'
import { captureException } from '../../../../firebase-backend/sentry'
import { DOWNLOAD_CHANGE_BATCH_SIZE } from '../constants'
import {
    PersonalCloudUpdateBatch,
    PersonalCloudUpdateType,
    DownloadClientUpdatesReturnType,
    MediaChangeInfo,
    PersonalCloudClientStorageType,
    PersonalCloudDeviceId,
    DownloadTranslationLayerDependencies,
} from '../../types'
import {
    constructAnnotationUrl,
    constructPageFromRemote,
    constructAnnotationFromRemote,
} from '../utils'
import {
    DownloadStorageUtils,
    createDownloadStorageUtils,
} from '../storage-utils'
import type { IdField, AutoPk } from '../../../../storage/types'
import { STORAGE_VERSIONS } from '../../../../browser-extension/storage/versions'
import type { SharedList } from '../../../../content-sharing/types'
import type * as clientDataTypes from '../../../../types/core-data-types/client'

const IGNORED_COLLECTIONS = new Set([
    'personalAnnotationSelector',
    'personalTag',
])

function calcPersonalDataChangeQuery(
    params: DownloadTranslationLayerDependencies,
) {
    const query: any = { createdWhen: { $gt: params.startTime } }
    if (params.filterByCollectionNames) {
        query.collection = { $in: params.filterByCollectionNames }
    }
    return query
}

export async function countClientUpdatesV24(
    params: DownloadTranslationLayerDependencies,
): Promise<number> {
    const storageUtils = await createDownloadStorageUtils(params)
    return storageUtils.count(
        'personalDataChange',
        calcPersonalDataChangeQuery(params),
    )
}

export async function downloadClientUpdatesV24(
    params: DownloadTranslationLayerDependencies,
): Promise<DownloadClientUpdatesReturnType> {
    const storageUtils = await createDownloadStorageUtils(params)
    const resultLimit = params.__queryResultLimit ?? DOWNLOAD_CHANGE_BATCH_SIZE

    const changes = await storageUtils.findMany<
        PersonalDataChange & {
            createdByDevice: PersonalCloudDeviceId
        }
    >('personalDataChange', calcPersonalDataChangeQuery(params), {
        limit: resultLimit,
        order: [['createdWhen', 'asc']],
    })

    let lastSeen = params.startTime
    let changesProcessed = 0
    let ownChangesProcessed = 0

    const batch: PersonalCloudUpdateBatch = []
    for (const change of changes) {
        lastSeen = change.createdWhen
        changesProcessed += 1
        if (change.createdByDevice === params.deviceId) {
            ownChangesProcessed += 1
            continue
        }
        if (IGNORED_COLLECTIONS.has(change.collection)) {
            continue
        }

        try {
            const updates = await prepareChangeForDownload({
                ...params,
                storageUtils,
                change,
            })
            batch.push(...updates)
        } catch (err) {
            if (params.disableFailsafes) {
                throw err
            }

            await captureException(err, {
                user: params.userId && { id: params.userId },
                extra: {
                    clientSchemaVersion: params.clientSchemaVersion,
                    clientDeviceType: params.clientDeviceType,
                    createdByDevice: params.deviceId ?? null,
                    change,
                },
            })
        }
    }

    // Remove any fields with missing values from the `where` clauses
    for (const update of batch) {
        if (
            update.type !== PersonalCloudUpdateType.Delete &&
            update.type !== PersonalCloudUpdateType.Overwrite
        ) {
            continue
        }
        if (update.where == null) {
            continue
        }
        for (const key in update.where!) {
            if (update.where[key] == null) {
                delete update.where[key]
            }
        }
    }

    return {
        batch,
        lastSeen,
        maybeHasMore: changes.length === resultLimit,
        changesProcessed,
        ownChangesProcessed,
    }
}

async function prepareChangeForDownload(
    params: DownloadTranslationLayerDependencies & {
        storageUtils: DownloadStorageUtils
        change: PersonalDataChange & {
            createdByDevice: PersonalCloudDeviceId
        }
    },
): Promise<PersonalCloudUpdateBatch> {
    const { change, storageUtils } = params

    if (change.type === DataChangeType.ListTreeMove) {
        return [
            {
                type: PersonalCloudUpdateType.ListTreeMove,
                rootNodeLocalListId: change.info.localListId,
                parentLocalListId: change.info.parentLocalListId ?? null,
            },
        ]
    } else if (change.type === DataChangeType.ListTreeDelete) {
        return [
            {
                type: PersonalCloudUpdateType.ListTreeDelete,
                rootNodeLocalListId: change.info.localListId,
            },
        ]
    } else if (
        change.type === DataChangeType.Create ||
        change.type === DataChangeType.Modify
    ) {
        if (change.collection === ':media') {
            const changeInfo: MediaChangeInfo = change.info!
            const mediaPath = change.objectId
            if (
                changeInfo.type === 'htmlBody' ||
                changeInfo.type === 'pdfContent'
            ) {
                return [
                    {
                        type: PersonalCloudUpdateType.Overwrite,
                        storage: PersonalCloudClientStorageType.Persistent,
                        collection: 'docContent',
                        where: {
                            normalizedUrl: changeInfo.normalizedUrl,
                            storedContentType: changeInfo.type,
                        },
                        object: {},
                        media: {
                            content: {
                                path: mediaPath,
                                type:
                                    changeInfo.type === 'pdfContent'
                                        ? 'json'
                                        : 'text',
                            },
                        },
                    },
                ]
            } else if (changeInfo.type === 'favIcon') {
                return [
                    {
                        type: PersonalCloudUpdateType.Overwrite,
                        storage: PersonalCloudClientStorageType.Normal,
                        collection: 'favIcons',
                        where: { hostname: changeInfo.hostname },
                        object: {},
                        media: { favIcon: { path: mediaPath, type: 'binary' } },
                    },
                ]
            }
        }

        const object = await storageUtils.findOne(change.collection, {
            id: change.objectId,
        })
        if (!object) {
            return []
        }

        if (change.collection === 'personalContentMetadata') {
            const metadata = object as PersonalContentMetadata & IdField
            const { locator } = await storageUtils.findBaseLocatorByMetadata(
                metadata.id,
            )
            if (
                !locator ||
                // If dealing with pageMetadata, accessDate must be defined
                (change.info?.pageMetadata && metadata.accessDate == null)
            ) {
                return []
            }

            if (change.info?.pageMetadata) {
                return [
                    {
                        type: PersonalCloudUpdateType.Overwrite,
                        collection: 'pageMetadata',
                        object: {
                            normalizedPageUrl: locator.location,
                            doi: metadata.doi ?? undefined,
                            title: metadata.metadataTitle ?? undefined,
                            annotation: metadata.annotation ?? undefined,
                            sourceName: metadata.sourceName ?? undefined,
                            description: metadata.description ?? undefined,
                            journalName: metadata.journalName ?? undefined,
                            journalPage: metadata.journalPage ?? undefined,
                            journalIssue: metadata.journalIssue ?? undefined,
                            journalVolume: metadata.journalVolume ?? undefined,
                            previewImageUrl:
                                metadata.previewImageUrl ?? undefined,
                            releaseDate: metadata.releaseDate ?? undefined,
                            accessDate: metadata.accessDate,
                        } as clientDataTypes.PageMetadata,
                    },
                ]
            }

            return [
                {
                    type: PersonalCloudUpdateType.Overwrite,
                    collection: 'pages',
                    object: constructPageFromRemote(metadata, locator),
                },
            ]
        } else if (change.collection === 'personalContentEntity') {
            const entity = object as PersonalContentEntity & {
                personalContentMetadata: AutoPk
            }
            const { locator } = await storageUtils.findBaseLocatorByMetadata(
                entity.personalContentMetadata,
            )
            if (!locator) {
                return []
            }

            return [
                {
                    type: PersonalCloudUpdateType.Overwrite,
                    collection: 'pageEntities',
                    object: {
                        id: entity.localId,
                        name: entity.name,
                        order: entity.order,
                        isPrimary: entity.isPrimary,
                        normalizedPageUrl: locator.location,
                        additionalName: entity.additionalName ?? undefined,
                    } as clientDataTypes.PageEntity,
                },
            ]
        } else if (change.collection === 'personalContentLocator') {
            if (
                params.clientSchemaVersion.getTime() <
                STORAGE_VERSIONS[26].version.getTime()
            ) {
                return []
            }

            const locator = object as PersonalContentLocator &
                IdField & {
                    createdByDevice: PersonalCloudDeviceId
                    personalContentMetadata: AutoPk
                }
            // For now, we only locally support the case where a locator is for a PDF page
            if (
                locator.format !== ContentLocatorFormat.PDF ||
                locator.localId == null
            ) {
                return []
            }

            const {
                locator: baseLocator,
            } = await storageUtils.findBaseLocatorByMetadata(
                locator.personalContentMetadata,
            )
            if (!baseLocator) {
                return []
            }

            const downloadedObject = {
                id: locator.localId,
                fingerprint: locator.fingerprint ?? null,
                fingerprintScheme: locator.fingerprintScheme ?? null,
                location: locator.location,
                locationType: locator.locationType,
                locationScheme: locator.locationScheme,
                normalizedUrl: baseLocator.location,
                deviceId:
                    locator.createdByDevice === params.deviceId
                        ? null
                        : locator.createdByDevice,
                originalLocation: locator.originalLocation,
                format: locator.format,
                lastVisited: locator.lastVisited,
                status: locator.status ?? null,
                primary: locator.primary,
                valid: locator.valid,
                version: locator.version,
            }
            if (!downloadedObject.status) {
                delete downloadedObject.status
            }
            return [
                {
                    type: PersonalCloudUpdateType.Overwrite,
                    collection: 'locators',
                    object: downloadedObject,
                },
            ]
        } else if (change.collection === 'personalContentRead') {
            const read = object as PersonalContentRead & {
                personalContentMetadata: number | string
            }
            const { locator } = await storageUtils.findBaseLocatorByMetadata(
                read.personalContentMetadata,
            )
            return [
                {
                    type: PersonalCloudUpdateType.Overwrite,
                    collection: 'visits',
                    object: {
                        url: locator.location,
                        time: read.readWhen,
                        duration: read.readDuration,
                        scrollMaxPx: read.scrollMaxPixel,
                        scrollMaxPerc: read.scrollMaxPercentage,
                        scrollPerc: read.scrollEndPercentage,
                        scrollPx: read.scrollEndPixel,
                    },
                },
            ]
        } else if (change.collection === 'personalBookmark') {
            const bookmark = object as PersonalBookmark & {
                personalContentMetadata: string
            }
            const { locator } = await storageUtils.findBaseLocatorByMetadata(
                bookmark.personalContentMetadata,
            )

            if (!locator) {
                return []
            }
            return [
                {
                    type: PersonalCloudUpdateType.Overwrite,
                    collection: 'bookmarks',
                    object: {
                        url: locator.location,
                        time: bookmark.createdWhen,
                    },
                },
            ]
        } else if (change.collection === 'personalAnnotation') {
            const annotation = object as PersonalAnnotation & {
                id: string | number
                personalContentMetadata: number | string
            }
            if (annotation.comment === '*memex-debug*: download error') {
                throw new Error(
                    `You created a special annotation meant to create a server-side download error`,
                )
            }
            const {
                locator,
                metadata,
            } = await storageUtils.findBaseLocatorByMetadata(
                annotation.personalContentMetadata,
            )

            if (!locator || !metadata) {
                return []
            }
            const selector = await storageUtils.findOne<
                PersonalAnnotationSelector
            >('personalAnnotationSelector', {
                personalAnnotation: annotation.id,
            })
            return [
                {
                    type: PersonalCloudUpdateType.Overwrite,
                    collection: 'annotations',
                    object: constructAnnotationFromRemote(
                        annotation,
                        metadata,
                        locator,
                        selector,
                    ),
                },
            ]
        } else if (change.collection === 'personalAnnotationPrivacyLevel') {
            const annotationPrivacyLevel = object as PersonalAnnotationPrivacyLevel & {
                personalAnnotation: string
            }
            const annotation = await storageUtils.findOne<
                PersonalAnnotation & { personalContentMetadata: string }
            >('personalAnnotation', {
                id: annotationPrivacyLevel.personalAnnotation,
            })
            if (!annotation) {
                return []
            }
            const { locator } = await storageUtils.findBaseLocatorByMetadata(
                annotation.personalContentMetadata,
            )

            const annotationUrl =
                locator != null &&
                constructAnnotationUrl(locator.location, annotation.localId)
            if (!annotationUrl) {
                return []
            }
            return [
                {
                    type: PersonalCloudUpdateType.Overwrite,
                    collection: 'annotationPrivacyLevels',
                    object: {
                        annotation: annotationUrl,
                        id: annotationPrivacyLevel.localId,
                        privacyLevel: annotationPrivacyLevel.privacyLevel,
                        createdWhen: annotationPrivacyLevel.createdWhen,
                        updatedWhen:
                            annotationPrivacyLevel.updatedWhen ?? undefined,
                    },
                },
            ]
        } else if (change.collection === 'personalAnnotationListEntry') {
            const listEntry = object as PersonalAnnotationListEntry & {
                personalList: string
                personalAnnotation: string
            }
            const [annotation, list] = await Promise.all([
                storageUtils.findOne<
                    PersonalAnnotation & { personalContentMetadata: AutoPk }
                >('personalAnnotation', {
                    id: listEntry.personalAnnotation,
                }),
                storageUtils.findOne<PersonalList>('personalList', {
                    id: listEntry.personalList,
                }),
            ])

            if (!annotation || !list) {
                return []
            }

            const { locator } = await storageUtils.findBaseLocatorByMetadata(
                annotation.personalContentMetadata,
            )

            if (!locator) {
                return []
            }

            return [
                {
                    type: PersonalCloudUpdateType.Overwrite,
                    collection: 'annotListEntries',
                    object: {
                        listId: list.localId,
                        url: constructAnnotationUrl(
                            locator.location,
                            annotation.localId,
                        ),
                        createdAt: listEntry.createdWhen,
                    },
                },
            ]
        } else if (change.collection === 'personalAnnotationShare') {
            const annotationShare = object as PersonalAnnotationShare & {
                personalAnnotation: string
            }
            const annotation = await storageUtils.findOne<
                PersonalAnnotation & { personalContentMetadata: string }
            >('personalAnnotation', {
                id: annotationShare.personalAnnotation,
            })
            if (!annotation) {
                return []
            }

            const { locator } = await storageUtils.findBaseLocatorByMetadata(
                annotation.personalContentMetadata,
            )

            const annotationUrl =
                locator != null &&
                constructAnnotationUrl(locator.location, annotation.localId)
            if (!annotationUrl) {
                return []
            }
            return [
                {
                    type: PersonalCloudUpdateType.Overwrite,
                    collection: 'sharedAnnotationMetadata',
                    object: {
                        localId: annotationUrl,
                        remoteId: annotationShare.remoteId,
                        excludeFromLists: annotationShare.excludeFromLists,
                    },
                },
            ]
        } else if (change.collection === 'personalTagConnection') {
            const tagConnection = object as PersonalTagConnection & {
                personalTag: AutoPk
                objectId: AutoPk
            }

            let tagUrl: string
            if (tagConnection.collection === 'personalContentMetadata') {
                const {
                    locator,
                } = await storageUtils.findBaseLocatorByMetadata(
                    tagConnection.objectId,
                )
                tagUrl = locator?.location
            } else if (tagConnection.collection === 'personalAnnotation') {
                const annotation = await storageUtils.findOne<
                    PersonalAnnotation & { personalContentMetadata: string }
                >(tagConnection.collection, {
                    id: tagConnection.objectId,
                })

                const {
                    locator,
                } = await storageUtils.findBaseLocatorByMetadata(
                    annotation.personalContentMetadata,
                )
                tagUrl =
                    locator != null &&
                    constructAnnotationUrl(locator.location, annotation.localId)
            }
            if (!tagUrl) {
                return []
            }

            const tag = await storageUtils.findOne('personalTag', {
                id: tagConnection.personalTag,
            })

            return [
                {
                    type: PersonalCloudUpdateType.Overwrite,
                    collection: 'tags',
                    object: {
                        url: tagUrl,
                        name: tag.name,
                    },
                },
            ]
        } else if (change.collection === 'personalFollowedList') {
            const list = object as PersonalFollowedList
            const sharedList:
                | (SharedList & { creator: AutoPk })
                | null = await params.storageManager
                .collection('sharedList')
                .findObject({ id: list.sharedList })

            if (!sharedList) {
                return []
            }

            return [
                {
                    type: PersonalCloudUpdateType.Overwrite,
                    collection: 'followedList',
                    object: {
                        platform: sharedList.platform,
                        sharedList: list.sharedList,
                        creator: sharedList.creator,
                        name: sharedList.title,
                        type: sharedList.type ?? undefined,
                        lastSync: undefined,
                    },
                },
            ]
        } else if (change.collection === 'personalList') {
            const list = object as PersonalList
            return [
                {
                    type: PersonalCloudUpdateType.Overwrite,
                    collection: 'customLists',
                    object: {
                        name: list.name,
                        id: list.localId,
                        searchableName:
                            list.type === 'page-link' ? undefined : list.name,
                        type: list.type ?? undefined,
                        isNestable: list.isNestable,
                        isDeletable: list.isDeletable,
                        createdAt: list.createdWhen,
                    },
                },
            ]
        } else if (change.collection === 'personalListTree') {
            if (
                params.clientSchemaVersion.getTime() <
                STORAGE_VERSIONS[36].version.getTime()
            ) {
                return []
            }

            const listTree = object as PersonalListTree & {
                personalList: AutoPk
                parentListId: AutoPk
            }

            return [
                {
                    type: PersonalCloudUpdateType.Overwrite,
                    collection: 'customListTrees',
                    object: {
                        id: listTree.localId,
                        order: listTree.order,
                        listId: listTree.localListId ?? null,
                        linkTarget: listTree.localLinkTarget ?? null,
                        path: listTree.localPath ?? null,
                        parentListId: listTree?.localParentListId ?? null,
                        createdWhen: listTree.createdWhen.valueOf(),
                        updatedWhen: listTree.updatedWhen.valueOf(),
                    },
                },
            ]
        } else if (change.collection === 'personalListDescription') {
            const listDescription = object as PersonalListDescription & {
                personalList: string
            }
            const parentList = await storageUtils.findOne<PersonalList>(
                'personalList',
                {
                    id: listDescription.personalList,
                },
            )

            if (!parentList) {
                return []
            }

            return [
                {
                    type: PersonalCloudUpdateType.Overwrite,
                    collection: 'customListDescriptions',
                    object: {
                        listId: parentList.localId,
                        description: listDescription.description,
                    },
                },
            ]
        } else if (change.collection === 'personalListEntry') {
            const listEntry = object as PersonalListEntry & {
                personalList: string
                personalContentMetadata: string
            }
            const [{ locator }, list] = await Promise.all([
                storageUtils.findBaseLocatorByMetadata(
                    listEntry.personalContentMetadata,
                ),
                storageUtils.findOne<PersonalList>('personalList', {
                    id: listEntry.personalList,
                }),
            ])

            if (!locator || !list) {
                return []
            }

            return [
                {
                    type: PersonalCloudUpdateType.Overwrite,
                    collection: 'pageListEntries',
                    object: {
                        listId: list.localId,
                        pageUrl: locator.location,
                        fullUrl: locator.originalLocation,
                        createdAt: listEntry.createdWhen,
                    },
                },
            ]
        } else if (change.collection === 'personalListShare') {
            const listShareMetadata = object as PersonalListShare & {
                personalList: string
            }
            const list = await storageUtils.findOne<PersonalList>(
                'personalList',
                {
                    id: listShareMetadata.personalList,
                },
            )
            if (!list) {
                return []
            }

            return [
                {
                    type: PersonalCloudUpdateType.Overwrite,
                    collection: 'sharedListMetadata',
                    object: {
                        localId: list.localId,
                        remoteId: listShareMetadata.remoteId,
                        private: listShareMetadata.private,
                    },
                },
            ]
        } else if (change.collection === 'personalTextTemplate') {
            const template = object as PersonalTextTemplate
            return [
                {
                    type: PersonalCloudUpdateType.Overwrite,
                    collection: 'templates',
                    object: {
                        id: template.localId,
                        title: template.title,
                        code: template.code,
                        order: template.order,
                        isFavourite: template.isFavourite,
                        outputFormat: template.outputFormat,
                    },
                },
            ]
        } else if (change.collection === 'personalMemexSetting') {
            const template = object as PersonalMemexSetting
            return [
                {
                    type: PersonalCloudUpdateType.Overwrite,
                    collection: 'settings',
                    object: {
                        key: template.name,
                        value: template.value,
                    },
                },
            ]
        }
    } else if (change.type === DataChangeType.Delete) {
        if (change.collection === 'personalContentMetadata') {
            return [
                {
                    type: PersonalCloudUpdateType.Delete,
                    collection: 'pages',
                    where: { url: change.info?.normalizedUrl },
                },
                {
                    type: PersonalCloudUpdateType.Delete,
                    collection: 'pageMetadata',
                    where: { normalizedPageUrl: change.info?.normalizedUrl },
                },
            ]
        } else if (change.collection === 'personalContentEntity') {
            return [
                {
                    type: PersonalCloudUpdateType.Delete,
                    collection: 'pageEntities',
                    where: { id: change.info?.localId },
                },
            ]
        } else if (change.collection === 'personalContentLocator') {
            if (!change.info?.id) {
                return []
            }
            return [
                {
                    type: PersonalCloudUpdateType.Delete,
                    collection: 'locators',
                    where: { id: change.info.id },
                },
            ]
        } else if (change.collection === 'personalContentRead') {
            return [
                {
                    type: PersonalCloudUpdateType.Delete,
                    collection: 'visits',
                    where: {
                        url: change.info.url,
                        time: change.info.time,
                    },
                },
            ]
        } else if (change.collection === 'personalBookmark') {
            return [
                {
                    type: PersonalCloudUpdateType.Delete,
                    collection: 'bookmarks',
                    where: {
                        url: change.info.url,
                    },
                },
            ]
        } else if (change.collection === 'personalAnnotation') {
            return [
                {
                    type: PersonalCloudUpdateType.Delete,
                    collection: 'annotations',
                    where: {
                        url: change.info.url,
                    },
                },
            ]
        } else if (change.collection === 'personalAnnotationPrivacyLevel') {
            return [
                {
                    type: PersonalCloudUpdateType.Delete,
                    collection: 'annotationPrivacyLevels',
                    where: { id: change.info.id },
                },
            ]
        } else if (change.collection === 'personalAnnotationListEntry') {
            return [
                {
                    type: PersonalCloudUpdateType.Delete,
                    collection: 'annotListEntries',
                    where: { listId: change.info.listId, url: change.info.url },
                },
            ]
        } else if (change.collection === 'personalAnnotationShare') {
            return [
                {
                    type: PersonalCloudUpdateType.Delete,
                    collection: 'sharedAnnotationMetadata',
                    where: { localId: change.info.localId },
                },
            ]
        } else if (change.collection === 'personalTagConnection') {
            return [
                {
                    type: PersonalCloudUpdateType.Delete,
                    collection: 'tags',
                    where: { url: change.info.url, name: change.info.name },
                },
            ]
        } else if (change.collection === 'personalFollowedList') {
            return [
                {
                    type: PersonalCloudUpdateType.Delete,
                    collection: 'followedListEntry',
                    where: { followedList: change.info.sharedList },
                },
                {
                    type: PersonalCloudUpdateType.Delete,
                    collection: 'followedList',
                    where: { sharedList: change.info.sharedList },
                },
            ]
        } else if (change.collection === 'personalList') {
            return [
                {
                    type: PersonalCloudUpdateType.Delete,
                    collection: 'customLists',
                    where: { id: change.info.id },
                },
            ]
        } else if (change.collection === 'personalListTree') {
            return [
                {
                    type: PersonalCloudUpdateType.Delete,
                    collection: 'customListTrees',
                    where: { id: change.info.id },
                },
            ]
        } else if (change.collection === 'personalListDescription') {
            return [
                {
                    type: PersonalCloudUpdateType.Delete,
                    collection: 'customListDescriptions',
                    where: { listId: change.info.listId },
                },
            ]
        } else if (change.collection === 'personalListEntry') {
            return [
                {
                    type: PersonalCloudUpdateType.Delete,
                    collection: 'pageListEntries',
                    where: {
                        listId: change.info.listId,
                        pageUrl: change.info.pageUrl,
                    },
                },
            ]
        } else if (change.collection === 'personalListShare') {
            return [
                {
                    type: PersonalCloudUpdateType.Delete,
                    collection: 'sharedListMetadata',
                    where: { localId: change.info.localId },
                },
            ]
        } else if (change.collection === 'personalTextTemplate') {
            return [
                {
                    type: PersonalCloudUpdateType.Delete,
                    collection: 'templates',
                    where: { id: change.info.id },
                },
            ]
        } else if (change.collection === 'personalMemexSetting') {
            return [
                {
                    type: PersonalCloudUpdateType.Delete,
                    collection: 'settings',
                    where: { key: change.info.key },
                },
            ]
        }
    }

    throw new Error(
        `Don't know how to process '${change.type}' change, collection '${change.collection}' for download`,
    )
}
