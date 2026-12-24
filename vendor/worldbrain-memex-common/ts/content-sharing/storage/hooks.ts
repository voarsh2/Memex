import type { Timestamp } from 'firebase-admin/firestore'
import type { BatchOperation } from '@worldbrain/storex/ts'
import { makeStorageReference } from '../../storage/references'
import type { StorageHooks } from '../../storage/hooks/types'
import type {
    SharedListEntry,
    SharedAnnotation,
    SharedPageInfo,
    SharedAnnotationListEntry,
    SharedListDeleteAction,
} from '../../web-interface/types/storex-generated/content-sharing'
import type {
    SharedListReference,
    SharedListEntryReference,
    SharedAnnotationListEntryReference,
    SharedContentLocator,
    SharedContentFingerprint,
} from '../types'
import type {
    PersonalFollowedList,
    PersonalAnnotation,
    PersonalAnnotationListEntry,
    PersonalAnnotationPrivacyLevel,
    PersonalAnnotationSelector,
    PersonalAnnotationShare,
    PersonalContentMetadata,
    PersonalList,
    PersonalListShare,
    PersonalListEntry,
} from '../../web-interface/types/storex-generated/personal-cloud'
import {
    LocationSchemeType,
    ContentLocatorFormat,
    ContentLocatorType,
    DataChangeType,
} from '../../personal-cloud/storage/types'
import type { AutoPk, IdField } from '../../storage/types'
import { doesUrlPointToPdf, isMemexPageAPdf } from '../../page-indexing/utils'
import { constructAnnotationUrl } from '../../personal-cloud/backend/translation-layer/utils'
import type { WithFirestoreTimestamps } from '../../storage/hooks/types'
import { AnnotationPrivacyLevels } from '../../annotations/types'
import { createPersonalCloudStorageUtils, parseListMemberIds } from './utils'
import { setCloudflareListTimestamp } from '../utils'

export const CONTENT_SHARING_HOOKS: StorageHooks = {
    processNewSharedContentFingerprint: {
        collection: 'sharedContentFingerprint',
        operation: 'create',
        numberOfGroups: 0,
        userField: 'creator',
        function: async (context) => {
            const fingerprint: SharedContentFingerprint &
                IdField & {
                    creator: AutoPk
                } = await context.getObject()

            const storageUtils = await createPersonalCloudStorageUtils({
                getSqlStorageMananager: context.getSqlStorageMananager,
                storageManager: context.storageManager,
                userId: context.userReference.id,
                getNow: context.getNow,
            })

            // Add personalContentLocator, if not there (affords page creation from web UI)
            const existingLocator = await storageUtils.findOne(
                'personalContentLocator',
                { fingerprint: fingerprint.fingerprint },
            )
            if (existingLocator != null) {
                return
            }
            const now = context.getNow()
            const { contentMetadata } =
                await storageUtils.findContentMetadataByNormalizedUrl(
                    fingerprint.normalizedUrl,
                )
            if (!contentMetadata) {
                return
            }
            const sharedContentLocator = await context.storageManager
                .collection('sharedContentLocator')
                .findObject<SharedContentLocator>({
                    normalizedUrl: fingerprint.normalizedUrl,
                })
            if (!sharedContentLocator) {
                return
            }
            await storageUtils.create('personalContentLocator', {
                personalContentMetadata: contentMetadata.id,
                locationType: ContentLocatorType.Remote,
                locationScheme: LocationSchemeType.NormalizedUrlV1,
                format: ContentLocatorFormat.PDF,
                originalLocation: sharedContentLocator.originalUrl,
                location: context.normalizeUrl(
                    sharedContentLocator.originalUrl,
                ),
                localId: now, // TODO: Do we have a better way to generate these local IDs?
                version: 0,
                valid: true,
                primary: true,
                fingerprint: fingerprint.fingerprint,
                fingerprintScheme: fingerprint.fingerprintScheme,
                lastVisited: now,
            })
        },
    },
    processNewSharedPageInfo: {
        collection: 'sharedPageInfo',
        operation: 'create',
        numberOfGroups: 0,
        userField: 'creator',
        function: async (context) => {
            const pageInfo: WithFirestoreTimestamps<SharedPageInfo> &
                IdField & {
                    creator: AutoPk
                } = await context.getObject()

            const storageUtils = await createPersonalCloudStorageUtils({
                getSqlStorageMananager: context.getSqlStorageMananager,
                storageManager: context.storageManager,
                userId: context.userReference.id,
                getNow: context.getNow,
            })

            // Add personalContentMetata+personalContentLocator+personalContentRead if not there (affords page creation from web UI)
            let contentLocator =
                await storageUtils.findContentLocatorByNormalizedUrl(
                    pageInfo.normalizedUrl,
                )
            if (contentLocator != null) {
                return
            }
            const isPdf = isMemexPageAPdf({ url: pageInfo.originalUrl })

            const contentMetadata = await storageUtils.create<
                PersonalContentMetadata & IdField
            >(
                'personalContentMetadata',
                {
                    canonicalUrl: pageInfo.originalUrl,
                    title: pageInfo.fullTitle ?? null,
                    lang: null,
                },
                { increaseBlockCount: true },
            )
            contentLocator = await storageUtils.create(
                'personalContentLocator',
                {
                    personalContentMetadata: contentMetadata.id,
                    locationType: isPdf
                        ? ContentLocatorType.MemexCloud
                        : ContentLocatorType.Remote,
                    locationScheme: LocationSchemeType.NormalizedUrlV1,
                    format: isPdf
                        ? ContentLocatorFormat.PDF
                        : ContentLocatorFormat.HTML,
                    location: pageInfo.normalizedUrl,
                    originalLocation: pageInfo.originalUrl,
                    version: 0,
                    valid: true,
                    primary: true,
                    contentSize: null,
                    fingerprint: null,
                    lastVisited: 0,
                    localId: null,
                },
            )
            await storageUtils.create('personalContentRead', {
                personalContentMetadata: contentMetadata.id,
                personalContentLocator: contentLocator.id,
                readWhen:
                    process.env.NODE_ENV === 'test'
                        ? pageInfo.createdWhen
                        : pageInfo.createdWhen.toMillis(),
                readDuration: null,
                scrollEndPercentage: null,
                scrollMaxPercentage: null,
                scrollMaxPixel: null,
                scrollEndPixel: null,
                pageTotal: null,
                pageEnd: null,
                pageMax: null,
            })
        },
    },
    processNewListEntry: {
        collection: 'sharedListEntry',
        operation: 'create',
        numberOfGroups: 0,
        userField: 'creator',
        function: async (context) => {
            const listEntry: WithFirestoreTimestamps<SharedListEntry> & {
                id: AutoPk
                sharedList: AutoPk
                creator: AutoPk
            } = await context.getObject()
            const listReference = makeStorageReference<SharedListReference>(
                'shared-list-reference',
                listEntry.sharedList,
            )
            const entryReference =
                makeStorageReference<SharedListEntryReference>(
                    'shared-list-entry-reference',
                    listEntry.id,
                )
            await context.services.activityStreams.addActivity({
                entityType: 'sharedList',
                entity: listReference,
                activityType: 'sharedListEntry',
                activity: {
                    entryReference,
                },
            })

            await setCloudflareListTimestamp(
                {
                    sharedList: listEntry.sharedList,
                    timestamp: Date.now() + 5000,
                },
                context,
            )

            const storageUtils = await createPersonalCloudStorageUtils({
                getSqlStorageMananager: context.getSqlStorageMananager,
                storageManager: context.storageManager,
                userId: context.userReference.id,
                getNow: context.getNow,
            })

            // Add personalListEntry if not there (affords page creation from web UI)
            const { contentMetadata } =
                await storageUtils.findContentMetadataByNormalizedUrl(
                    listEntry.normalizedUrl,
                )
            const listShare = await storageUtils.findOne<
                PersonalListShare & { personalList: AutoPk }
            >('personalListShare', { remoteId: listEntry.sharedList })

            if (contentMetadata && listShare) {
                await storageUtils.findOrCreate('personalListEntry', {
                    personalContentMetadata: contentMetadata.id,
                    personalList: listShare.personalList,
                })
            }
        },
    },
    processDeletedListEntry: {
        collection: 'sharedListEntry',
        operation: 'delete',
        numberOfGroups: 0,
        userField: 'creator',
        function: async (context) => {
            const listEntry: WithFirestoreTimestamps<SharedListEntry> & {
                id: AutoPk
                sharedList: AutoPk
                creator: AutoPk
            } = await context.getObject()

            await setCloudflareListTimestamp(
                {
                    sharedList: listEntry.sharedList,
                    timestamp: Date.now() + 5000,
                },
                context,
            )
        },
    },
    processNewAnnotationListEntry: {
        collection: 'sharedAnnotationListEntry',
        operation: 'create',
        numberOfGroups: 0,
        userField: 'creator',
        function: async (context) => {
            const annotationEntry: WithFirestoreTimestamps<SharedAnnotationListEntry> &
                IdField & { sharedList: AutoPk } = await context.getObject()
            const listEntry: SharedListEntry & IdField =
                await context.storageManager.operation(
                    'findObject',
                    'sharedListEntry',
                    {
                        sharedList: annotationEntry.sharedList,
                        normalizedUrl: annotationEntry.normalizedPageUrl,
                    },
                )
            const listEntryReference =
                makeStorageReference<SharedListEntryReference>(
                    'shared-list-entry-reference',
                    listEntry.id,
                )
            const annotationEntryReference =
                makeStorageReference<SharedAnnotationListEntryReference>(
                    'shared-annotation-list-entry-reference',
                    annotationEntry.id,
                )

            // Inform followers of activity on the parent page
            await context.services.activityStreams.addActivity({
                entityType: 'sharedListEntry',
                entity: listEntryReference,
                activityType: 'annotationListEntry',
                activity: {
                    annotationEntryReference,
                },
                follow: { home: true },
            })
            await setCloudflareListTimestamp(
                {
                    sharedList: annotationEntry.sharedList,
                    timestamp: Date.now() + 5000,
                },
                context,
            )
        },
    },
    processDeletedAnnotationListEntry: {
        collection: 'sharedAnnotationListEntry',
        operation: 'delete',
        numberOfGroups: 0,
        userField: 'creator',
        function: async (context) => {
            // If this was the last annotation for this list entry, we want to alert all list followers
            const annotationEntry: WithFirestoreTimestamps<SharedAnnotationListEntry> &
                IdField & { sharedList: AutoPk } = await context.getObject()

            await setCloudflareListTimestamp(
                {
                    sharedList: annotationEntry.sharedList,
                    timestamp: Date.now() + 5000,
                },
                context,
            )
        },
    },
    processNewSharedAnnotation: {
        collection: 'sharedAnnotation',
        operation: 'create',
        numberOfGroups: 0,
        userField: 'creator',
        function: async (context) => {
            const sharedAnnotation: WithFirestoreTimestamps<SharedAnnotation> &
                IdField & { creator: AutoPk } = await context.getObject()

            // This is mainly here for tests setup where one Storex instance can have 2 hook middlewares of different users
            if (sharedAnnotation.creator !== context.userReference.id) {
                return
            }

            let localAnnotId: number
            if (process.env.NODE_ENV === 'test') {
                localAnnotId = sharedAnnotation.createdWhen
            } else {
                localAnnotId = sharedAnnotation.createdWhen.toMillis()
            }

            const storageUtils = await createPersonalCloudStorageUtils({
                getSqlStorageMananager: context.getSqlStorageMananager,
                storageManager: context.storageManager,
                userId: context.userReference.id,
                getNow: context.getNow,
            })

            const existingShare = await storageUtils.findOne(
                'personalAnnotationShare',
                {
                    remoteId: sharedAnnotation.id,
                },
            )
            if (existingShare) {
                return
            }

            let locator = await storageUtils.findContentLocatorByNormalizedUrl(
                sharedAnnotation.normalizedPageUrl,
            )
            if (!locator) {
                const pageInfo: SharedPageInfo =
                    await context.storageManager.operation(
                        'findObject',
                        'sharedPageInfo',
                        {
                            normalizedUrl: sharedAnnotation.normalizedPageUrl,
                        },
                    )
                if (!pageInfo?.normalizedUrl || !pageInfo?.originalUrl) {
                    return
                }
                const contentMetadata = await storageUtils.create<
                    PersonalContentMetadata & IdField
                >('personalContentMetadata', {
                    canonicalUrl: pageInfo.originalUrl,
                    title: pageInfo.fullTitle ?? null,
                    lang: null,
                    description: null,
                })
                locator = await storageUtils.create('personalContentLocator', {
                    personalContentMetadata: contentMetadata.id,
                    locationType: ContentLocatorType.Remote,
                    locationScheme: LocationSchemeType.NormalizedUrlV1,
                    format: doesUrlPointToPdf(pageInfo.normalizedUrl)
                        ? ContentLocatorFormat.PDF
                        : ContentLocatorFormat.HTML,
                    location: pageInfo.normalizedUrl,
                    originalLocation: pageInfo.originalUrl,
                    version: 0,
                    valid: true,
                    primary: true,
                    contentSize: null,
                    fingerprint: null,
                    lastVisited: Date.now(),
                })
            }

            const personalAnnotation: Omit<
                PersonalAnnotation,
                'createdWhen' | 'updatedWhen'
            > & {
                personalContentMetadata: AutoPk
            } = {
                personalContentMetadata: locator.personalContentMetadata,
                localId: localAnnotId.toString(),
                comment: sharedAnnotation.comment ?? null,
                body: sharedAnnotation.body ?? null,
            }
            const storedPersonalAnnotation = await storageUtils.create<
                PersonalAnnotation & IdField
            >('personalAnnotation', personalAnnotation)

            if (sharedAnnotation.selector) {
                try {
                    const parsedSelector = JSON.parse(sharedAnnotation.selector)
                    await storageUtils.create<
                        PersonalAnnotationSelector & IdField
                    >('personalAnnotationSelector', {
                        personalAnnotation: storedPersonalAnnotation.id,
                        selector: parsedSelector,
                    })
                } catch (err) {
                    console.warn(
                        'Could not parse selector for annotation:',
                        sharedAnnotation,
                    )
                }
            }

            const annotationShare: Omit<
                PersonalAnnotationShare,
                'createdWhen' | 'updatedWhen'
            > & {
                personalAnnotation: AutoPk
            } = {
                personalAnnotation: storedPersonalAnnotation.id,
                remoteId: sharedAnnotation.id as string,
                excludeFromLists: false,
            }
            await storageUtils.create(
                'personalAnnotationShare',
                annotationShare,
            )

            let privacyLevel = AnnotationPrivacyLevels.SHARED
            // If sharedAnnotationListEntries exist, then the annotation is "selectively shared" and thus needs
            //  to have "PROTECTED" privacy level and have personalAnnotationListEntries
            const sharedAnnotationListEntries: Array<
                SharedAnnotationListEntry & {
                    sharedList: AutoPk
                }
            > = await context.storageManager.operation(
                'findObjects',
                'sharedAnnotationListEntry',
                { sharedAnnotation: sharedAnnotation.id },
            )

            const personalListShares: Array<
                PersonalListShare & { personalList: AutoPk }
            > =
                sharedAnnotationListEntries.length > 0
                    ? await storageUtils.findManyUsingIn(
                          'personalListShare',
                          {},
                          'remoteId',
                          sharedAnnotationListEntries.map(
                              (entry) => entry.sharedList,
                          ),
                      )
                    : []

            for (const { personalList } of personalListShares) {
                privacyLevel = AnnotationPrivacyLevels.PROTECTED
                await storageUtils.create('personalAnnotationListEntry', {
                    personalAnnotation: storedPersonalAnnotation.id,
                    personalList,
                })
            }

            const annotationPrivacyLevel: Omit<
                PersonalAnnotationPrivacyLevel,
                'createdWhen' | 'updatedWhen'
            > & {
                personalAnnotation: AutoPk
            } = {
                privacyLevel,
                localId: localAnnotId,
                personalAnnotation: storedPersonalAnnotation.id,
            }
            await storageUtils.create(
                'personalAnnotationPrivacyLevel',
                annotationPrivacyLevel,
            )

            if (storageUtils.userDataWriteCount > 0) {
                await context.backendServices?.pushMessaging.sendToUser(
                    context.userReference,
                    { type: 'downloadClientUpdates' },
                )
            }
        },
    },
    processDeletedSharedAnnotation: {
        collection: 'sharedAnnotation',
        operation: 'delete',
        numberOfGroups: 0,
        userField: 'creator',
        function: async (context) => {
            const sharedAnnotation: SharedAnnotation &
                IdField & { creator: AutoPk } = await context.getObject()

            const storageUtils = await createPersonalCloudStorageUtils({
                getSqlStorageMananager: context.getSqlStorageMananager,
                storageManager: context.storageManager,
                userId: context.userReference.id,
                getNow: context.getNow,
            })

            // This gets us the personalAnnotation ID, which we can use to look up all the other assoc. personal* data
            const annotationShare = await storageUtils.findOne<
                PersonalAnnotationShare & {
                    id: AutoPk
                    personalAnnotation: AutoPk
                }
            >('personalAnnotationShare', {
                remoteId: sharedAnnotation.id,
            })
            if (!annotationShare) {
                await context.captureException(
                    new Error(`Could not find associated PersonalAnnotationShare for deleted SharedAnnotation:
                id: ${sharedAnnotation.id} - creator: ${sharedAnnotation.creator}`),
                )
                return
            }

            const annotationListEntries = await storageUtils.findMany<
                PersonalAnnotationListEntry & {
                    id: AutoPk
                    personalList: AutoPk
                }
            >('personalAnnotationListEntry', {
                personalAnnotation: annotationShare.personalAnnotation,
            })
            const annotationPrivacyLevel = await storageUtils.findOne<
                PersonalAnnotationPrivacyLevel & { id: AutoPk }
            >('personalAnnotationPrivacyLevel', {
                personalAnnotation: annotationShare.personalAnnotation,
            })
            const annotationSelector = await storageUtils.findOne<{
                id: AutoPk
            }>('personalAnnotationSelector', {
                personalAnnotation: annotationShare.personalAnnotation,
            })
            const annotation = await storageUtils.findOne<
                PersonalAnnotation & {
                    id: AutoPk
                    personalContentMetadata: AutoPk
                }
            >('personalAnnotation', {
                id: annotationShare.personalAnnotation,
            })
            if (!annotation) {
                await context.captureException(
                    new Error(`Could not find associated PersonalAnnotation for deleted SharedAnnotation:
                id: ${sharedAnnotation.id} - creator: ${sharedAnnotation.creator}`),
                )
                return
            }

            // We gotta get the base locator to get the underlying page URL to be able to form the full local annot ID
            const { locator } = await storageUtils.findBaseLocatorByMetadata(
                annotation.personalContentMetadata,
            )
            if (!locator) {
                await context.captureException(
                    new Error(`Could not find associated PersonalContentLocator for associated PersonalAnnotation for deleted SharedAnnotation:
                id: ${sharedAnnotation.id} - creator: ${sharedAnnotation.creator} - personalAnnotation: ${annotation.id}`),
                )
                return
            }
            const localAnnotId = constructAnnotationUrl(
                locator.location,
                annotation.localId,
            )

            // Now we delete all the personal* data we found, which should create sync entries to delete locally on all devices
            if (annotationListEntries.length > 0) {
                const listIds = new Set(
                    annotationListEntries.map((entry) => entry.personalList),
                )
                const lists = await storageUtils.findManyByIds<
                    PersonalList & { id: AutoPk }
                >('personalList', [...listIds])
                const listLookup = new Map<AutoPk, PersonalList>(
                    lists.map((list) => [list.id, list]),
                )

                await storageUtils.deleteMany(
                    annotationListEntries.map((entry) => ({
                        collection: 'personalAnnotationListEntry',
                        id: entry.id,
                        changeInfo: {
                            url: localAnnotId,
                            listId:
                                listLookup.get(entry.personalList)?.localId ??
                                null,
                        },
                    })),
                )
            }
            if (annotationPrivacyLevel) {
                await storageUtils.deleteById(
                    'personalAnnotationPrivacyLevel',
                    annotationPrivacyLevel.id,
                    {
                        id: annotationPrivacyLevel.localId,
                    },
                )
            }
            await storageUtils.deleteById(
                'personalAnnotationShare',
                annotationShare.id,
                { localId: localAnnotId },
            )
            if (annotationSelector) {
                await storageUtils.deleteById(
                    'personalAnnotationSelector',
                    annotationSelector.id,
                )
            }
            if (annotation) {
                await storageUtils.deleteById(
                    'personalAnnotation',
                    annotation.id,
                    { url: localAnnotId },
                )
            }
        },
    },
    processSharedListDeleteAction: {
        collection: 'sharedListDeleteAction',
        operation: 'create',
        numberOfGroups: 0,
        function: async (context) => {
            const storageManager =
                (await context.getSqlStorageMananager?.()) ??
                context.storageManager

            const listDeleteAction = await context.getObject<
                SharedListDeleteAction & { sharedList: AutoPk }
            >()
            // This is here for tests setup where one Storex instance can have 2 hook middlewares of different users
            if (!listDeleteAction) {
                return
            }

            /** These contain sync DL entries to delete local data associated with the deleted cloud personal* collections. */
            const syncEntryCreationBatch: BatchOperation[] = []

            // Each user needs to have their data queried and deleted separately as personal* collections are grouped by user
            await Promise.all(
                parseListMemberIds(listDeleteAction).map(seedUserDeleteInfo),
            )

            await storageManager.backend.operation(
                'executeBatch',
                syncEntryCreationBatch,
            )

            // Ensure we delete the record which triggered this hook
            await storageManager
                .collection('sharedListDeleteAction')
                .deleteObjects({
                    id: context.objectId,
                })

            async function seedUserDeleteInfo(userId: AutoPk): Promise<void> {
                const listShare: PersonalListShare &
                    IdField & {
                        personalList: AutoPk
                        user: AutoPk
                    } = await storageManager
                    .collection('personalListShare')
                    .findObject({
                        user: userId,
                        remoteId: listDeleteAction.sharedList,
                    })

                if (!listShare) {
                    return
                }
                const list: PersonalList &
                    IdField & {
                        user: AutoPk
                    } = await storageManager
                    .collection('personalList')
                    .findObject({
                        user: userId,
                        id: listShare.personalList,
                    })
                const followedList: PersonalFollowedList &
                    IdField & {
                        user: AutoPk
                    } = await storageManager
                    .collection('personalFollowedList')
                    .findObject({
                        user: userId,
                        sharedList: listDeleteAction.sharedList,
                    })

                const pageListEntries: Array<
                    PersonalListEntry &
                        IdField & {
                            user: AutoPk
                            personalList: AutoPk
                            personalContentMetadata: AutoPk
                        }
                > = await storageManager
                    .collection('personalListEntry')
                    .findObjects({
                        user: userId,
                        personalList: listShare.personalList,
                    })
                const annotListEntries: Array<
                    PersonalAnnotationListEntry &
                        IdField & {
                            user: AutoPk
                            personalList: AutoPk
                            personalAnnotation: AutoPk
                        }
                > = await storageManager
                    .collection('personalAnnotationListEntry')
                    .findObjects({
                        user: userId,
                        personalList: listShare.personalList,
                    })

                const deleteInfoByCollection: {
                    [coll: string]: Array<{ id: AutoPk; changeInfo: any }>
                } = {
                    personalAnnotationListEntry: [],
                    personalFollowedList: [],
                    personalListEntry: [],
                    personalListShare: [],
                    personalList: [],
                }
                deleteInfoByCollection.personalFollowedList.push({
                    id: followedList.id,
                    changeInfo: { sharedList: followedList.sharedList },
                })
                deleteInfoByCollection.personalListEntry.push(
                    ...pageListEntries.map((entry) => ({
                        id: entry.id,
                        changeInfo: { listId: list.localId },
                    })),
                )
                deleteInfoByCollection.personalAnnotationListEntry.push(
                    ...annotListEntries.map((entry) => ({
                        id: entry.id,
                        changeInfo: { listId: list.localId },
                    })),
                )
                deleteInfoByCollection.personalListShare.push({
                    id: listShare.id,
                    changeInfo: { localId: list.localId },
                })
                deleteInfoByCollection.personalList.push({
                    id: list.id,
                    changeInfo: { id: list.localId },
                })

                for (const collection in deleteInfoByCollection) {
                    const infos = deleteInfoByCollection[collection]
                    if (!infos.length) {
                        continue
                    }

                    // TODO: Do deletes in an executeBatch op
                    await storageManager.collection(collection).deleteObjects({
                        user: userId,
                        id: { $in: infos.map((info) => info.id) },
                    })

                    for (const info of infos) {
                        syncEntryCreationBatch.push({
                            operation: 'createObject',
                            collection: 'personalDataChange',
                            args: {
                                user: userId,
                                createdWhen: Date.now(),
                                createdByDevice: null,
                                type: DataChangeType.Delete,
                                collection,
                                objectId: info.id,
                                info: info.changeInfo,
                            },
                        })
                    }
                }
            }
        },
    },
}
