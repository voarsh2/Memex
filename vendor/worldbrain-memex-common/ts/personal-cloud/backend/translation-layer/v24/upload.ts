import { extractUrlParts } from '../../../../url-utils/extract-parts'
import type { URLParts } from '../../../../url-utils/extract-parts/types'
import type { OperationBatch } from '@worldbrain/storex/ts'
import type { AutoPk, IdField } from '../../../../storage/types'
import {
    PersonalCloudUpdateType,
    PersonalCloudUpdatePush,
    PersonalCloudClientInstruction,
    PersonalCloudClientInstructionType,
    PersonalCloudClientStorageType,
    UploadClientUpdatesResult as _UploadClientUpdatesResult,
    UploadTranslationLayerDependencies,
    PersonalCloudMediaContentType,
} from '../../types'
import {
    LocationSchemeType,
    ContentLocatorType,
    ContentLocatorFormat,
    DataChangeType,
} from '../../../storage/types'
import type { UserReference } from '../../../../web-interface/types/users'
import type {
    PersonalContentLocator,
    PersonalContentRead,
    PersonalTagConnection,
    PersonalAnnotation,
    PersonalListShare,
    PersonalList,
    PersonalAnnotationSelector,
    PersonalAnnotationShare,
    PersonalAnnotationPrivacyLevel,
    PersonalContentMetadata,
    PersonalAnnotationListEntry,
    PersonalListDescription,
    PersonalFollowedList,
    PersonalListTree,
    PersonalContentEntity,
} from '../../../../web-interface/types/storex-generated/personal-cloud'
import type { ContentLocator } from '../../../../page-indexing/types'
import { isMemexPageAPdf } from '../../../../page-indexing/utils'
import * as contentSharingHandlers from '../../../../content-sharing/backend/change-handlers'
import {
    extractIdFromAnnotationUrl,
    doesPageRequireTitleFetching,
    doesPageRequireTextFetching,
} from '../utils'
import { createUploadStorageUtils, DeleteReference } from '../storage-utils'
import { DATE_FIELDS } from './constants'
import type * as clientDataTypes from '../../../../types/core-data-types/client'
import type { SharedList } from '../../../../content-sharing/types'
import { maybeInt } from '../../../../utils/conversion'
import { TITLE_FETCH_ACTION_COLLECTION_NAME } from '../../../../opengraph/constants'
import { buildMediaStoragePath } from '../../utils'
import {
    buildMaterializedPath,
    extractMaterializedPathIds,
} from '../../../../content-sharing/utils'
import { moveTree } from '../../../../content-sharing/storage/move-tree'
import {
    insertOrderedItemBeforeIndex,
    pushOrderedItem,
} from '../../../../utils/item-ordering'
import {
    mapTreeTraverseAsync,
    ROOT_NODE_PARENT_ID,
} from '../../../../content-sharing/tree-utils'

// READ BEFORE EDITING
// `updates` comes from the client-side and can contain tampered data. As sunch,
// any use of data coming from `updates` should be handled with care. There are
// locally defined functions for a few common operations, like `findObjects` and
// `deleteObjects` that scope those operations down to users' personal data. Any
// direct usage of `storageManager` should be handled with care and security in mind.
interface UploadClientUpdatesResult extends _UploadClientUpdatesResult {
    userDataWriteCount: number
    annotationIdsForReadwise: AutoPk[]
}

export async function uploadClientUpdateV24({
    update,
    ...params
}: UploadTranslationLayerDependencies & {
    update: PersonalCloudUpdatePush
}): Promise<UploadClientUpdatesResult> {
    const storageUtils = await createUploadStorageUtils({
        ...params,
        deviceId: update.deviceId,
    })
    const userReference: UserReference = {
        type: 'user-reference',
        id: params.userId,
    }
    const contentSharingHandlerDependencies: contentSharingHandlers.ContentSharingHandlerDependencies =
        {
            ...params,
            userReference,
            storageUtils,
        }

    const clientInstructions: PersonalCloudClientInstruction[] = []
    const annotationIdsForReadwise: AutoPk[] = []

    const result = (): UploadClientUpdatesResult => ({
        clientInstructions,
        annotationIdsForReadwise,
        userDataWriteCount: storageUtils.userDataWriteCount,
    })

    preprocessUpdate(update)

    if (update.type === PersonalCloudUpdateType.ListTreeDelete) {
        const root = await storageUtils.findOne<
            PersonalListTree & IdField & { personalList: AutoPk }
        >('personalListTree', {
            localListId: update.rootNodeLocalListId,
        })
        const listTrees = await mapTreeTraverseAsync({
            root,
            strategy: 'dfs',
            cb: async (node) => node,
            getChildren: async (node) =>
                storageUtils.findMany<
                    PersonalListTree & IdField & { personalList: AutoPk }
                >('personalListTree', {
                    parentListId: node.personalList,
                }),
        })
        const personalListShares = await storageUtils.findMany<
            PersonalListShare & { personalList: AutoPk; user: AutoPk }
        >('personalListShare', {
            personalList: { $in: listTrees.map((tree) => tree.personalList) },
        })
        const sharedListIds = personalListShares.map((share) => share.remoteId)
        const personalListIds = listTrees.map((tree) => tree.personalList)

        // Note we gotta specify doc ID for deletes in Firestore, thus why we're looking up everything first then doing a batch delete
        type _GenericDoc = { id: IdField }
        const annotListEntries = await storageUtils.findMany<_GenericDoc>(
            'personalAnnotationListEntry',
            {
                personalList: { $in: personalListIds },
            },
        )
        const listEntries = await storageUtils.findMany<_GenericDoc>(
            'personalListEntry',
            {
                personalList: { $in: personalListIds },
            },
        )
        const listDescriptions = await storageUtils.findMany<_GenericDoc>(
            'personalListDescription',
            {
                personalList: { $in: personalListIds },
            },
        )
        const listShares = await storageUtils.findMany<_GenericDoc>(
            'personalListShare',
            {
                personalList: { $in: personalListIds },
            },
        )
        const followedLists = await storageUtils.findMany<_GenericDoc>(
            'personalFollowedList',
            {
                sharedList: { $in: sharedListIds },
            },
        )

        const batch: OperationBatch = [
            ...annotListEntries.map((entry) =>
                storageUtils.buildDeleteBatchOperation(
                    'personalAnnotationListEntry',
                    { id: entry.id },
                ),
            ),
            ...listEntries.map((entry) =>
                storageUtils.buildDeleteBatchOperation('personalListEntry', {
                    id: entry.id,
                }),
            ),
            ...listTrees.map((entry) =>
                storageUtils.buildDeleteBatchOperation('personalListTree', {
                    id: entry.id,
                }),
            ),
            ...listDescriptions.map((entry) =>
                storageUtils.buildDeleteBatchOperation(
                    'personalListDescription',
                    { id: entry.id },
                ),
            ),
            ...listTrees.map((entry) =>
                storageUtils.buildDeleteBatchOperation('personalList', {
                    id: entry.personalList,
                }),
            ),
            ...listShares.map((entry) =>
                storageUtils.buildDeleteBatchOperation('personalListShare', {
                    id: entry.id,
                }),
            ),
            ...followedLists.map((entry) =>
                storageUtils.buildDeleteBatchOperation('personalFollowedList', {
                    id: entry.id,
                }),
            ),
            // This triggers the DL-side of sync
            {
                placeholder: 'list-delete-entry',
                operation: 'createObject',
                collection: 'personalDataChange',
                args: {
                    user: params.userId,
                    createdWhen: params.getNow(),
                    createdByDevice: params.deviceId,
                    type: DataChangeType.ListTreeDelete,
                    collection: 'personalList',
                    objectId: root.personalList,
                    info: {
                        localListId: root.localListId,
                    },
                },
            },
        ]

        await params.storageManager.operation('executeBatch', batch)

        await contentSharingHandlers.processDeletedListTree({
            ...contentSharingHandlerDependencies,
            personalListShares,
        })

        return result()
    } else if (update.type === PersonalCloudUpdateType.ListTreeMove) {
        type ListTree = PersonalListTree &
            IdField & {
                linkTarget: AutoPk | null
                parentListId: AutoPk | null
                personalList: AutoPk | null
            }

        let nodeToChange: ListTree
        let newParentNode: ListTree
        const batch: OperationBatch = []
        await moveTree<ListTree>({
            nodeId: update.rootNodeLocalListId,
            newParentNodeId: update.parentLocalListId,
            selectNodeId: (node) => node.localListId ?? node.localLinkTarget,
            selectNodeParentId: (node) => node.localParentListId,
            retrieveNode: async (localListId) =>
                storageUtils.findOne<ListTree>('personalListTree', {
                    localListId,
                }),
            createNode: async (localListId, parentNode) => {
                const personalList = await storageUtils.findOne<
                    PersonalList & IdField
                >('personalList', { localId: localListId })
                if (!personalList) {
                    throw new Error(
                        `Cannot find personalList associated with local list ID for tree move:\nnode local list ID: ${localListId}, found: ${
                            personalList != null
                        }`,
                    )
                }
                const siblingListTrees = await storageUtils.findMany<ListTree>(
                    'personalListTree',
                    {
                        parentListId:
                            parentNode == null
                                ? ROOT_NODE_PARENT_ID
                                : parentNode.personalList,
                    },
                )
                const items = siblingListTrees.map((node) => ({
                    id: node.id,
                    key: node.order,
                }))
                const order =
                    items.length > 0
                        ? insertOrderedItemBeforeIndex(items, '', 0).create.key
                        : pushOrderedItem(items, '').create.key

                const createdNode = await storageUtils.create<ListTree>(
                    'personalListTree',
                    {
                        path:
                            parentNode != null
                                ? buildMaterializedPath(
                                      ...extractMaterializedPathIds(
                                          parentNode.path,
                                          'string',
                                      ),
                                      parentNode.personalList,
                                  )
                                : null,
                        localPath:
                            parentNode != null
                                ? buildMaterializedPath(
                                      ...extractMaterializedPathIds(
                                          parentNode.localPath,
                                          'number',
                                      ),
                                      parentNode.localListId,
                                  )
                                : null,
                        linkTarget: null, // TODO: How do I support links here?
                        parentListId:
                            parentNode?.personalList ?? ROOT_NODE_PARENT_ID,
                        localParentListId:
                            parentNode?.localListId ?? ROOT_NODE_PARENT_ID,
                        localLinkTarget: null,
                        localListId,
                        localId: localListId, // NOTE: I'm choosing to set the local ID to be the local customLists ID as that's guaranteed to be unique and 1:1 rel
                        order,
                        personalList: personalList.id,
                    },
                )

                // Remember nodes as we iterate past them
                if (localListId === update.rootNodeLocalListId) {
                    nodeToChange = createdNode
                }
                if (localListId === update.parentLocalListId) {
                    newParentNode = createdNode
                }
                if (
                    parentNode &&
                    parentNode.localListId === update.parentLocalListId
                ) {
                    newParentNode = parentNode
                }
                return createdNode
            },
            getChildrenOfNode: (node) =>
                storageUtils.findMany<ListTree>('personalListTree', {
                    parentListId: node.personalList,
                }),
            isNodeALeaf: (node) => node.linkTarget != null,
            updateNodesParent: (node, parentNode) => {
                // Remember nodes as we iterate past them
                if (node.localListId === update.rootNodeLocalListId) {
                    nodeToChange = node
                }
                if (
                    parentNode &&
                    parentNode.localListId === update.parentLocalListId
                ) {
                    newParentNode = parentNode
                }

                node.parentListId =
                    parentNode?.personalList ?? ROOT_NODE_PARENT_ID
                node.localParentListId = parentNode?.localListId ?? null
                node.path =
                    parentNode != null
                        ? buildMaterializedPath(
                              ...extractMaterializedPathIds(
                                  parentNode.path ?? '',
                                  'string',
                              ),
                              parentNode.personalList,
                          )
                        : null
                node.localPath =
                    parentNode != null
                        ? buildMaterializedPath(
                              ...extractMaterializedPathIds(
                                  parentNode.localPath ?? '',
                                  'number',
                              ),
                              parentNode.localListId,
                          )
                        : null

                batch.push(
                    storageUtils.buildUpdateBatchOperation(
                        'personalListTree',
                        node.id,
                        {
                            localParentListId: node.localParentListId,
                            parentListId: node.parentListId,
                            localPath: node.localPath,
                            path: node.path,
                        },
                    ),
                )
            },
            assertSuitableParent: (node) => {
                if (node?.linkTarget != null) {
                    throw new Error(
                        'Cannot move a list tree node to be a child of a link target node',
                    )
                }
            },
        })
        // Ensure the data change is in the batch to trigger the DL-side of sync
        batch.push({
            placeholder: 'tree-move-entry',
            operation: 'createObject',
            collection: 'personalDataChange',
            args: {
                user: params.userId,
                createdWhen: params.getNow(),
                createdByDevice: params.deviceId,
                type: DataChangeType.ListTreeMove,
                collection: 'personalListTree',
                objectId: nodeToChange.id,
                info: {
                    localListId: nodeToChange.localListId,
                    parentLocalListId: newParentNode?.localListId ?? null,
                },
            },
        })
        await params.storageManager.operation('executeBatch', batch)

        await contentSharingHandlers.processMoveListTree({
            ...contentSharingHandlerDependencies,
            rootPersonalListReference: {
                type: 'personal-list-reference',
                id: nodeToChange.personalList,
            },
            parentPersonalListReference: newParentNode
                ? {
                      type: 'personal-list-reference',
                      id: newParentNode.personalList,
                  }
                : null,
        })

        return result()
    }

    if (update.collection === 'pages') {
        if (update.type === PersonalCloudUpdateType.Overwrite) {
            const page = update.object as clientDataTypes.Page
            const normalizedUrl = page.url as string
            const isPdf = isMemexPageAPdf({ url: normalizedUrl })

            let { contentLocator, contentMetadata } =
                await storageUtils.findContentMetadataByNormalizedUrl(
                    normalizedUrl,
                )
            const updates = {
                canonicalUrl: page.canonicalUrl ?? page.fullUrl,
                title: page.fullTitle?.length > 0 ? page.fullTitle : null,
                lang: page.lang ?? null,
            }

            if (!contentLocator) {
                contentMetadata = await storageUtils.create(
                    'personalContentMetadata',
                    updates,
                    { increaseBlockCount: true },
                )
                // NOTE: This creates the 'base' personalContentLocator for this page - in the case of PDF pages, they will have more created as local `locators` get uploaded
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
                        location: normalizedUrl,
                        originalLocation: page.fullUrl,
                        version: 0, // TODO: we don't yet have a clear idea of concept of versions here - needs more thought
                        valid: true,
                        primary: true,
                        contentSize: null,
                        fingerprint: null,
                        lastVisited: 0,
                        localId: null,
                    },
                )
            } else if (contentMetadata) {
                await storageUtils.updateById(
                    'personalContentMetadata',
                    contentMetadata.id,
                    updates,
                )
                await contentSharingHandlers.processModifiedPage({
                    ...contentSharingHandlerDependencies,
                    normalizedPageUrl: normalizedUrl,
                    oldValue: contentMetadata,
                    newValue: updates,
                })
            }

            if (contentMetadata && doesPageRequireTitleFetching(page)) {
                await storageUtils.findOrCreate(
                    TITLE_FETCH_ACTION_COLLECTION_NAME,
                    {
                        personalContentMetadata: contentMetadata.id,
                    },
                    {},
                    { skipDataChange: true },
                )
            }

            if (contentMetadata && doesPageRequireTextFetching(page)) {
                await storageUtils.findOrCreate(
                    'personalPageTextFetchAction',
                    {
                        personalContentMetadata: contentMetadata.id,
                    },
                    {},
                    { skipDataChange: true },
                )
            } else if (contentMetadata) {
                clientInstructions.push({
                    type: PersonalCloudClientInstructionType.UploadToStorage,
                    storage: PersonalCloudClientStorageType.Persistent,
                    collection: 'docContent',
                    uploadWhere: { normalizedUrl },
                    uploadField: 'content',
                    uploadPath: buildMediaStoragePath({
                        subDir: 'docContent',
                        userId: params.userId,
                        fileName: contentMetadata.id,
                    }),
                    uploadContentType: isPdf
                        ? PersonalCloudMediaContentType.PDF
                        : PersonalCloudMediaContentType.HTML,
                    uploadAsJson: isPdf,
                    changeInfo: {
                        type: isPdf ? 'pdfContent' : 'htmlBody',
                        normalizedUrl,
                    },
                })

                let urlParts: URLParts
                try {
                    urlParts = extractUrlParts(page.fullUrl)
                } catch (e) {
                    console.error(e)
                    return result()
                }
                const { hostname } = urlParts
                clientInstructions.push({
                    type: PersonalCloudClientInstructionType.UploadToStorage,
                    storage: PersonalCloudClientStorageType.Normal,
                    collection: 'favIcons',
                    uploadWhere: { hostname },
                    uploadField: 'favIcon',
                    uploadPath: buildMediaStoragePath({
                        subDir: 'favIcon',
                        userId: params.userId,
                        fileName: hostname,
                    }),
                    changeInfo: {
                        type: 'favIcon',
                        hostname,
                    },
                })
            }
        } else if (update.type === PersonalCloudUpdateType.Delete) {
            const normalizedUrl = update.where.url as string
            const firstContentLocator =
                await storageUtils.findContentLocatorByNormalizedUrl(
                    normalizedUrl,
                )
            if (!firstContentLocator) {
                return result()
            }

            const allContentLocators: Array<
                PersonalContentLocator & {
                    id: AutoPk
                }
            > = await storageUtils.findMany(
                'personalContentLocator',
                {
                    personalContentMetadata:
                        firstContentLocator.personalContentMetadata,
                },
                {
                    order: [['locationType', 'asc']],
                },
            )
            const baseLocator = allContentLocators.find(
                (locator) => locator.localId == null,
            )

            await storageUtils.deleteMany([
                {
                    collection: 'personalContentMetadata',
                    id: firstContentLocator.personalContentMetadata,
                    changeInfo: baseLocator
                        ? { normalizedUrl: baseLocator.location }
                        : null,
                    decreaseBlockCount: true,
                },
                ...allContentLocators.map((locator) => ({
                    collection: 'personalContentLocator',
                    id: locator.id,
                    changeInfo: locator.localId
                        ? {
                              id: locator.localId,
                          }
                        : undefined,
                })),
            ])
        }
    } else if (update.collection === 'locators') {
        if (update.type === PersonalCloudUpdateType.Overwrite) {
            const localContentLocator: ContentLocator & IdField = update.object

            const { contentMetadata } =
                await storageUtils.findContentMetadataByNormalizedUrl(
                    localContentLocator.normalizedUrl,
                )

            if (!contentMetadata) {
                return result()
            }

            const existingLocator = await storageUtils.findOne<{
                id: AutoPk
            }>('personalContentLocator', {
                localId: localContentLocator.id,
            })
            const updates = {
                personalContentMetadata: contentMetadata.id,
                locationType: localContentLocator.locationType,
                locationScheme: localContentLocator.locationScheme,
                format: ContentLocatorFormat.PDF,
                location: localContentLocator.location,
                originalLocation: localContentLocator.originalLocation ?? null,
                localId: localContentLocator.id,
                version: localContentLocator.version,
                valid: localContentLocator.valid,
                primary: localContentLocator.primary,
                contentSize: localContentLocator.contentSize ?? null,
                fingerprint: localContentLocator.fingerprint ?? null,
                fingerprintScheme:
                    localContentLocator.fingerprintScheme ?? null,
                lastVisited: localContentLocator.lastVisited ?? null,
                status: localContentLocator.status ?? null,
            }
            if (!existingLocator) {
                await storageUtils.create('personalContentLocator', updates)
            } else {
                await storageUtils.updateById(
                    'personalContentLocator',
                    existingLocator.id,
                    updates,
                )
            }

            if (!existingLocator) {
                await contentSharingHandlers.processCreatedPDFUploadLocator({
                    ...contentSharingHandlerDependencies,
                    contentLocator: updates,
                    normalizedPageUrl: localContentLocator.normalizedUrl,
                })
            }
        } else if (update.type === PersonalCloudUpdateType.Delete) {
            // NOTE: this case should be handled when a delete for `pages` is uploaded
            return result()
        }
    } else if (update.collection === 'pageMetadata') {
        if (update.type === PersonalCloudUpdateType.Overwrite) {
            const pageMetadata = update.object as clientDataTypes.PageMetadata
            const { contentMetadata } =
                await storageUtils.findContentMetadataByNormalizedUrl(
                    pageMetadata.normalizedPageUrl,
                )
            if (!contentMetadata || !pageMetadata.accessDate) {
                return result()
            }
            const updates: PersonalContentMetadata = {
                ...contentMetadata,
                doi: pageMetadata.doi ?? null,
                metadataTitle: pageMetadata.title ?? null,
                annotation: pageMetadata.annotation ?? null,
                sourceName: pageMetadata.sourceName ?? null,
                journalName: pageMetadata.journalName ?? null,
                journalPage: pageMetadata.journalPage ?? null,
                journalIssue: pageMetadata.journalIssue ?? null,
                journalVolume: pageMetadata.journalVolume ?? null,
                previewImageUrl: pageMetadata.previewImageUrl ?? null,
                description: pageMetadata.description ?? null,
                releaseDate: pageMetadata.releaseDate ?? null,
                accessDate: pageMetadata.accessDate,
            }
            await storageUtils.updateById(
                'personalContentMetadata',
                contentMetadata.id,
                updates,
                { changeInfo: { pageMetadata: true } },
            )
        } else if (update.type === PersonalCloudUpdateType.Delete) {
            // NOTE: this case should be handled when a delete for `pages` is uploaded
            return result()
        }
    } else if (update.collection === 'pageEntities') {
        if (update.type === PersonalCloudUpdateType.Overwrite) {
            const pageEntity = update.object as clientDataTypes.PageEntity
            const { contentMetadata } =
                await storageUtils.findContentMetadataByNormalizedUrl(
                    pageEntity.normalizedPageUrl,
                )
            if (!contentMetadata) {
                return result()
            }
            const updates: PersonalContentEntity & {
                personalContentMetadata: AutoPk
            } = {
                name: pageEntity.name,
                localId: pageEntity.id,
                order: pageEntity.order,
                isPrimary: pageEntity.isPrimary,
                additionalName: pageEntity.additionalName ?? null,
                personalContentMetadata: contentMetadata.id,
            }

            const existingEntity = await storageUtils.findOne<
                PersonalContentEntity & IdField
            >('personalContentEntity', {
                localId: updates.localId,
                personalContentMetadata: updates.personalContentMetadata,
            })

            if (!existingEntity) {
                await storageUtils.create('personalContentEntity', updates)
            } else {
                await storageUtils.updateById(
                    'personalContentEntity',
                    existingEntity.id,
                    updates,
                )
            }
        } else if (update.type === PersonalCloudUpdateType.Delete) {
            const localId = update.where.id as number
            const contentEntity: PersonalContentEntity & IdField =
                await storageUtils.findOne('personalContentEntity', {
                    localId,
                })
            if (!contentEntity) {
                return result()
            }
            await storageUtils.deleteById(
                'personalContentEntity',
                contentEntity.id,
                { localId },
            )
        }
    } else if (update.collection === 'annotations') {
        if (update.type === PersonalCloudUpdateType.Overwrite) {
            const annotation = update.object
            if (annotation?.comment === '*memex-debug*: upload error') {
                throw new Error(
                    `You created a special annotation meant to create a server-side upload error`,
                )
            }

            const normalizedUrl = annotation.pageUrl
            const { contentMetadata } =
                await storageUtils.findContentMetadataByNormalizedUrl(
                    normalizedUrl,
                )
            if (!contentMetadata) {
                return result()
            }
            const updates: PersonalAnnotation & {
                personalContentMetadata: AutoPk
            } = {
                personalContentMetadata: contentMetadata.id,
                localId: extractIdFromAnnotationUrl(annotation.url),
                body: annotation.body ?? null,
                comment: annotation.comment ?? null,
                color: annotation.color ?? null,
                createdWhen: annotation.createdWhen.getTime(),
                updatedWhen: annotation.lastEdited?.getTime() ?? null,
            }

            const existingAnnotation = await storageUtils.findOne<
                PersonalAnnotation & IdField
            >('personalAnnotation', {
                localId: updates.localId,
                personalContentMetadata: updates.personalContentMetadata,
            })

            if (!existingAnnotation) {
                const newAnnotation = await storageUtils.create<
                    PersonalAnnotation & IdField
                >('personalAnnotation', updates, { increaseBlockCount: true })
                annotationIdsForReadwise.push(newAnnotation.id)

                if (annotation.selector != null) {
                    await storageUtils.create('personalAnnotationSelector', {
                        selector: annotation.selector,
                        personalAnnotation: newAnnotation.id,
                    })
                }
            } else {
                annotationIdsForReadwise.push(existingAnnotation.id)
                await storageUtils.updateById(
                    'personalAnnotation',
                    existingAnnotation.id,
                    updates,
                )
                await contentSharingHandlers.processModifiedAnnotation({
                    ...contentSharingHandlerDependencies,
                    personalAnnotationReference: {
                        type: 'personal-annotation-reference',
                        id: existingAnnotation.id,
                    },
                    oldValue: existingAnnotation,
                    newValue: updates,
                })
            }
        } else if (update.type === PersonalCloudUpdateType.Delete) {
            const annotationUrl = update.where.url as string
            const localId = extractIdFromAnnotationUrl(annotationUrl)
            const annotation = await storageUtils.findOne<
                PersonalAnnotation & IdField
            >('personalAnnotation', { localId })
            if (!annotation) {
                return result()
            }
            const selector = await storageUtils.findOne(
                'personalAnnotationSelector',
                {
                    personalAnnotation: annotation.id,
                },
            )

            const toDelete: DeleteReference[] = [
                {
                    collection: 'personalAnnotation',
                    id: annotation.id,
                    changeInfo: { url: annotationUrl },
                    decreaseBlockCount: true,
                },
            ]
            if (selector != null) {
                toDelete.push({
                    collection: 'personalAnnotationSelector',
                    id: selector.id,
                })
            }

            await storageUtils.deleteMany(toDelete)
            await contentSharingHandlers.processDeletedAnnotation({
                ...contentSharingHandlerDependencies,
                personalAnnotationReference: {
                    type: 'personal-annotation-reference',
                    id: annotation.id,
                },
                localId,
            })
        }
    } else if (update.collection === 'annotationPrivacyLevels') {
        if (update.type === PersonalCloudUpdateType.Overwrite) {
            const annotationPrivacyLevel = update.object
            const localId = extractIdFromAnnotationUrl(
                annotationPrivacyLevel.annotation,
            )

            const annotation = await storageUtils.findOne<
                PersonalAnnotation &
                    IdField & { personalContentMetadata: AutoPk }
            >('personalAnnotation', { localId })

            if (!annotation) {
                return result()
            }

            const isPdf = isMemexPageAPdf({
                url: annotationPrivacyLevel.annotation,
            })

            const { locator } = await storageUtils.findLocatorByMetadata({
                metadataId: annotation.personalContentMetadata,
                locationType: isPdf ? ContentLocatorType.MemexCloud : undefined,
            })

            const contentMetadata = await storageUtils.findOne<
                PersonalContentMetadata & IdField
            >('personalContentMetadata', {
                id: annotation.personalContentMetadata,
            })

            if (!contentMetadata || !locator) {
                return result()
            }

            const updates = {
                personalAnnotation: annotation.id,
                localId: annotationPrivacyLevel.id,
                privacyLevel: annotationPrivacyLevel.privacyLevel,
                createdWhen: annotationPrivacyLevel.createdWhen.getTime(),
                updatedWhen:
                    annotationPrivacyLevel.updatedWhen?.getTime() ?? null,
            }

            const existing = await storageUtils.findOne<
                PersonalAnnotationPrivacyLevel & IdField
            >('personalAnnotationPrivacyLevel', {
                personalAnnotation: annotation.id,
            })
            if (existing) {
                await storageUtils.updateById(
                    'personalAnnotationPrivacyLevel',
                    existing.id,
                    updates,
                )
                const existingShare = await storageUtils.findOne<
                    PersonalAnnotationShare & IdField
                >('personalAnnotationShare', {
                    personalAnnotation: annotation.id,
                })

                if (!existingShare) {
                    return result()
                }

                const annotationSelector =
                    await storageUtils.findOne<PersonalAnnotationSelector>(
                        'personalAnnotationSelector',
                        {
                            personalAnnotation: annotation.id,
                        },
                    )

                await contentSharingHandlers.processModifiedAnnotationPrivacyLevel(
                    {
                        ...contentSharingHandlerDependencies,
                        personalAnnotationSelector: annotationSelector,
                        personalContentMetadata: contentMetadata,
                        nextPrivacyLevel: annotationPrivacyLevel,
                        previousPrivacyLevel: existing,
                        personalAnnotation: annotation,
                        annotationShare: existingShare,
                        normalizedPageUrl: locator.location,
                    },
                )
            } else {
                await storageUtils.create(
                    'personalAnnotationPrivacyLevel',
                    updates,
                )
                await contentSharingHandlers.processCreatedAnnotationPrivacyLevel(
                    {
                        ...contentSharingHandlerDependencies,
                    },
                )
            }
        } else if (update.type === PersonalCloudUpdateType.Delete) {
            const localId = update.where.id as string
            const existing = await storageUtils.findOne(
                'personalAnnotationPrivacyLevel',
                {
                    localId,
                },
            )

            await storageUtils.deleteById(
                'personalAnnotationPrivacyLevel',
                existing.id,
                {
                    id: localId,
                },
            )
            await contentSharingHandlers.processDeletedAnnotationPrivacyLevel({
                ...contentSharingHandlerDependencies,
            })
        }
    } else if (update.collection === 'annotListEntries') {
        const annotListEntry =
            update.type === PersonalCloudUpdateType.Overwrite
                ? update.object
                : update.where

        const [personalAnnotation, personalList] = await Promise.all([
            storageUtils.findOne<
                PersonalAnnotation &
                    IdField & { personalContentMetadata: AutoPk }
            >('personalAnnotation', {
                localId: extractIdFromAnnotationUrl(annotListEntry.url),
            }),
            storageUtils.findOne<PersonalList & IdField>('personalList', {
                localId: annotListEntry.listId,
            }),
        ])
        if (!personalAnnotation || !personalList) {
            return result()
        }

        annotationIdsForReadwise.push(personalAnnotation.id)

        if (update.type === PersonalCloudUpdateType.Overwrite) {
            const { created } = await storageUtils.findOrCreate(
                'personalAnnotationListEntry',
                {
                    personalAnnotation: personalAnnotation.id,
                    personalList: personalList.id,
                    createdWhen: annotListEntry.createdAt.getTime(),
                },
            )

            if (created) {
                const { locator } =
                    await storageUtils.findBaseLocatorByMetadata(
                        personalAnnotation.personalContentMetadata,
                    )
                await contentSharingHandlers.processCreatedAnnotationListEntry({
                    ...contentSharingHandlerDependencies,
                    personalAnnotationRef: {
                        type: 'personal-annotation-reference',
                        id: personalAnnotation.id,
                    },
                    personalListRef: {
                        type: 'personal-list-reference',
                        id: personalList.id,
                    },
                    normalizedPageUrl: locator.location,
                })
            }
        } else if (update.type === PersonalCloudUpdateType.Delete) {
            const existing = await storageUtils.findOne<
                PersonalAnnotationListEntry &
                    IdField & { personalAnnotation: AutoPk }
            >('personalAnnotationListEntry', {
                personalAnnotation: personalAnnotation.id,
                personalList: personalList.id,
            })

            if (!existing) {
                return result()
            }

            await storageUtils.deleteById(
                'personalAnnotationListEntry',
                existing.id,
                {
                    url: annotListEntry.url,
                    listId: annotListEntry.listId,
                },
            )

            await contentSharingHandlers.processDeletedAnnotationListEntry({
                ...contentSharingHandlerDependencies,
                personalListRef: {
                    type: 'personal-list-reference',
                    id: personalList.id,
                },
                personalAnnotationRef: {
                    type: 'personal-annotation-reference',
                    id: personalAnnotation.id,
                },
            })
        }
    } else if (update.collection === 'sharedAnnotationMetadata') {
        if (update.type === PersonalCloudUpdateType.Overwrite) {
            const shareMetadata = update.object
            const localAnnotationId = extractIdFromAnnotationUrl(
                shareMetadata.localId,
            )

            const annotation = await storageUtils.findOne<
                PersonalAnnotation & {
                    id: AutoPk
                    personalContentMetadata: AutoPk
                }
            >('personalAnnotation', {
                localId: localAnnotationId,
            })
            if (!annotation) {
                return result()
            }

            const isPdf = isMemexPageAPdf({ url: shareMetadata.localId })

            const { locator } = await storageUtils.findLocatorByMetadata({
                metadataId: annotation.personalContentMetadata,
                locationType: isPdf ? ContentLocatorType.MemexCloud : undefined,
            })

            const contentMetadata = await storageUtils.findOne<
                PersonalContentMetadata & IdField
            >('personalContentMetadata', {
                id: annotation.personalContentMetadata,
            })

            if (!contentMetadata || !locator) {
                return result()
            }

            const existing = await storageUtils.findOne<
                PersonalAnnotationShare & IdField
            >('personalAnnotationShare', {
                personalAnnotation: annotation.id,
            })

            const updates: Omit<
                PersonalAnnotationShare,
                'createdWhen' | 'updatedWhen'
            > & {
                personalAnnotation: AutoPk
            } = {
                excludeFromLists: !!shareMetadata.excludeFromLists,
                personalAnnotation: annotation.id,
                remoteId: shareMetadata.remoteId,
            }

            if (existing) {
                await storageUtils.updateById(
                    'personalAnnotationShare',
                    existing.id,
                    updates,
                )
                await contentSharingHandlers.processModifiedAnnotationShare({
                    ...contentSharingHandlerDependencies,
                    sharedAnnotationReference: {
                        type: 'shared-annotation-reference',
                        id: updates.remoteId,
                    },
                    personalContentMetadata: contentMetadata,
                    normalizedPageUrl: locator.location,
                    personalAnnotation: annotation,
                    oldValue: existing,
                    newValue: updates,
                })
            } else {
                await storageUtils.create('personalAnnotationShare', updates)
                const annotationSelector =
                    await storageUtils.findOne<PersonalAnnotationSelector>(
                        'personalAnnotationSelector',
                        {
                            personalAnnotation: annotation.id,
                        },
                    )

                await contentSharingHandlers.processCreatedAnnotationShare({
                    ...contentSharingHandlerDependencies,
                    personalAnnotationSelector: annotationSelector,
                    personalContentMetadata: contentMetadata,
                    normalizedPageUrl: locator.location,
                    personalAnnotation: annotation,
                    annotationShare: updates,
                    isPdf,
                })
            }
        } else if (update.type === PersonalCloudUpdateType.Delete) {
            const annotationUrl = update.where.localId as string
            const localAnnotationId = extractIdFromAnnotationUrl(annotationUrl)

            const annotation = await storageUtils.findOne<
                PersonalAnnotation & IdField
            >('personalAnnotation', {
                localId: localAnnotationId,
            })
            if (!annotation) {
                return result()
            }
            const existing = await storageUtils.findOne<
                PersonalAnnotationShare & IdField
            >('personalAnnotationShare', {
                personalAnnotation: annotation.id,
            })
            if (!existing) {
                return result()
            }
            await storageUtils.deleteById(
                'personalAnnotationShare',
                existing.id,
                {
                    localId: annotationUrl,
                },
            )
            await contentSharingHandlers.processDeletedAnnotationShare({
                ...contentSharingHandlerDependencies,
                annotationShare: existing,
            })
        }
    } else if (update.collection === 'bookmarks') {
        if (update.type === PersonalCloudUpdateType.Overwrite) {
            const bookmark = update.object
            const normalizedUrl = bookmark.url
            const { contentMetadata } =
                await storageUtils.findContentMetadataByNormalizedUrl(
                    normalizedUrl,
                )
            if (!contentMetadata) {
                return result()
            }
            await storageUtils.findOrCreate(
                'personalBookmark',
                { personalContentMetadata: contentMetadata.id },
                {
                    personalContentMetadata: contentMetadata.id,
                    createdWhen: bookmark.time,
                },
            )
        } else if (update.type === PersonalCloudUpdateType.Delete) {
            const normalizedUrl = update.where.url as string
            const { contentMetadata } =
                await storageUtils.findContentMetadataByNormalizedUrl(
                    normalizedUrl,
                )
            if (!contentMetadata) {
                return result()
            }
            const existing = await storageUtils.findOne('personalBookmark', {
                personalContentMetadata: contentMetadata.id,
            })
            if (!existing) {
                return result()
            }
            await storageUtils.deleteById('personalBookmark', existing.id, {
                url: normalizedUrl,
            })
        }
    } else if (update.collection === 'visits') {
        if (update.type === PersonalCloudUpdateType.Overwrite) {
            const visit = update.object
            const { contentMetadata, contentLocator } =
                await storageUtils.findContentMetadataByNormalizedUrl(visit.url)
            if (!contentMetadata) {
                return result()
            }
            const updates = {
                personalContentMetadata: contentMetadata.id,
                personalContentLocator: contentLocator.id,
                readWhen: visit.time,
                readDuration: visit.duration ?? null,
                scrollEndPercentage: visit.scrollPerc ?? null,
                scrollMaxPercentage: visit.scrollMaxPerc ?? null,
                scrollMaxPixel: visit.scrollMaxPx ?? null,
                scrollEndPixel: visit.scrollPx ?? null,
                pageTotal: null,
                pageEnd: null,
                pageMax: null,
            }
            const contentRead = await storageUtils.findOne(
                'personalContentRead',
                {
                    readWhen: visit.time,
                    personalContentMetadata: contentMetadata.id,
                },
            )
            if (!contentRead) {
                await storageUtils.updateById(
                    'personalContentLocator',
                    contentLocator.id,
                    { lastVisited: updates.readWhen },
                )
                await storageUtils.create('personalContentRead', updates)
            } else {
                await storageUtils.updateById(
                    'personalContentRead',
                    contentRead.id,
                    updates,
                )
            }
        } else if (update.type === PersonalCloudUpdateType.Delete) {
            const time = update.where.time
            const normalizedUrl = update.where.url as string

            const { contentMetadata, contentLocator } =
                await storageUtils.findContentMetadataByNormalizedUrl(
                    normalizedUrl,
                )
            if (!contentMetadata) {
                return result()
            }

            const contentReads = await storageUtils.findMany<
                PersonalContentRead & { id: string | number }
            >(
                'personalContentRead',
                {
                    personalContentMetadata: contentMetadata.id,
                },
                { limit: 2 },
            )
            if (!contentReads.length) {
                return result()
            }

            const [latestRead, secondLatestRead] = contentReads.sort(
                (a, b) => b.readWhen - a.readWhen,
            )
            if (!latestRead) {
                return result()
            }

            await storageUtils.updateById(
                'personalContentLocator',
                contentLocator.id,
                { lastVisited: secondLatestRead?.readWhen ?? 0 },
            )
            await storageUtils.deleteById(
                'personalContentRead',
                latestRead.id,
                {
                    time,
                    url: normalizedUrl,
                },
            )
        }
    } else if (update.collection === 'tags') {
        if (update.type === PersonalCloudUpdateType.Overwrite) {
            const tag = update.object

            const { objectId, collection } =
                await storageUtils.findTagAssociatedData(tag.url)
            if (!objectId) {
                return result()
            }

            if (collection === 'personalAnnotation') {
                annotationIdsForReadwise.push(objectId)
            }

            const { object: storedTag } = await storageUtils.findOrCreate(
                'personalTag',
                {
                    name: tag.name,
                },
            )
            await storageUtils.findOrCreate('personalTagConnection', {
                personalTag: storedTag.id,
                collection,
                objectId,
            })
        } else if (update.type === PersonalCloudUpdateType.Delete) {
            const tagName = update.where.name
            const normalizedUrl = update.where.url as string

            const tag = await storageUtils.findOne('personalTag', {
                name: tagName,
            })
            if (!tag) {
                return result()
            }

            const { objectId, collection } =
                await storageUtils.findTagAssociatedData(normalizedUrl)
            if (!objectId) {
                return result()
            }

            if (collection === 'personalAnnotation') {
                annotationIdsForReadwise.push(objectId)
            }

            const [tagConnection, otherConnections] = await Promise.all([
                storageUtils.findOne<
                    PersonalTagConnection & { id: string | number }
                >('personalTagConnection', {
                    personalTag: tag.id,
                    collection,
                    objectId,
                }),
                storageUtils.findMany<PersonalTagConnection>(
                    'personalTagConnection',
                    { personalTag: tag.id },
                    { limit: 2 },
                ),
            ])

            await storageUtils.deleteById(
                'personalTagConnection',
                tagConnection.id,
                {
                    name: tagName,
                    url: normalizedUrl,
                },
            )

            // Ensure orphaned tags are removed
            // TODO: Remove this when we have a way to explicitly remove tags + update the ext's tag data model
            if (otherConnections.length === 1) {
                await storageUtils.deleteById('personalTag', tag.id)
            }
        }
    } else if (update.collection === 'customLists') {
        if (update.type === PersonalCloudUpdateType.Overwrite) {
            const localList = update.object
            const updates: Omit<PersonalList, 'updatedWhen'> = {
                type: localList.type ?? null,
                name: localList.name,
                localId: localList.id,
                isNestable: localList.isNestable ?? false,
                isDeletable: localList.isDeletable ?? false,
                createdWhen: localList.createdAt.getTime(),
            }

            const existing = await storageUtils.findOne<
                PersonalList & { id: AutoPk }
            >('personalList', {
                localId: localList.id,
            })
            if (existing) {
                await storageUtils.updateById(
                    'personalList',
                    existing.id,
                    updates,
                )
                await contentSharingHandlers.processModifiedList({
                    ...contentSharingHandlerDependencies,
                    personalList: updates,
                    personalListReference: {
                        type: 'personal-list-reference',
                        id: existing.id,
                    },
                })
            } else {
                await storageUtils.create('personalList', updates)
            }
        } else if (update.type === PersonalCloudUpdateType.Delete) {
            const localId = update.where.id
            const existing = await storageUtils.findOne('personalList', {
                localId,
            })

            if (!existing) {
                return result()
            }

            const { wasLocalOnlyList } =
                await contentSharingHandlers.processDeletedList({
                    ...contentSharingHandlerDependencies,
                    personalListReference: {
                        type: 'personal-list-reference',
                        id: existing.id,
                    },
                })
            if (wasLocalOnlyList) {
                await storageUtils.deleteById('personalList', existing.id, {
                    id: localId,
                })
            }
        }
    } else if (update.collection === 'customListTrees') {
        if (update.type === PersonalCloudUpdateType.Overwrite) {
            const localListTree =
                update.object as clientDataTypes.CustomListTree

            // NOTE: We're not yet supporting links, so we're taking some shortcuts with other code being able to assume the rel between
            //  trees and lists is 1:1. This will need to change though when we add link support.
            if (localListTree.listId == null) {
                return result()
            }

            const updates: PersonalListTree = {
                localId: localListTree.id,
                localListId: localListTree.listId,
                localLinkTarget: null,
                localPath: localListTree.path ?? null,
                localParentListId: localListTree.parentListId,
                order: localListTree.order,
                createdWhen: localListTree.createdWhen,
                updatedWhen: localListTree.updatedWhen,
            }

            // NOTE: Querying by list ID here, not tree ID. As we're not yet supporting links, so the rel between
            //  trees and lists should be 1:1 (for now). This will need to change though when we add link support.
            const existing = await storageUtils.findOne<
                PersonalListTree & {
                    id: AutoPk
                    personalList: AutoPk
                    linkTarget: AutoPk
                }
            >('personalListTree', { localListId: updates.localListId! })
            if (existing) {
                if (existing.order !== updates.order) {
                    await storageUtils.updateById(
                        'personalListTree',
                        existing.id,
                        {
                            order: updates.order,
                            updatedWhen: updates.updatedWhen,
                        },
                    )
                    await contentSharingHandlers.processModifiedListTree({
                        ...contentSharingHandlerDependencies,
                        personalListTree: {
                            ...existing,
                            ...updates,
                        },
                    })
                }
                return result()
            }

            // Grab all other PersonalLists assoc with this via path (ancestors) or other refs
            const localPathIds = !updates.localPath
                ? []
                : (extractMaterializedPathIds(
                      updates.localPath,
                      'number',
                  ) as number[])
            const personalLists = await storageUtils.findMany<
                PersonalList & IdField
            >('personalList', {
                localId: { $in: [...localPathIds, updates.localListId] },
            })
            let assocPersonalList: PersonalList & IdField
            let linkedPersonalList: PersonalList & IdField
            let parentPersonalList: PersonalList & IdField
            const personalIdByLocalIds = new Map<number, AutoPk>()
            for (const list of personalLists) {
                if (list.localId === updates.localListId) {
                    assocPersonalList = list
                    continue
                }
                if (list.localId === updates.localLinkTarget) {
                    linkedPersonalList = list
                }

                if (list.localId === updates.localParentListId) {
                    parentPersonalList = list
                }
                personalIdByLocalIds.set(list.localId, list.id)
            }

            if (!assocPersonalList && !linkedPersonalList) {
                throw new Error(
                    `Could not find associated personalList referenced by customListTrees record: ${updates}`,
                )
            }
            if (
                !parentPersonalList &&
                updates.localParentListId !== ROOT_NODE_PARENT_ID
            ) {
                throw new Error(
                    `Could not find associated parent personalList referenced by customListTrees record: ${updates}`,
                )
            }
            // Build PersonalListTree path from found ancestor PersonalList IDs
            if (personalIdByLocalIds.size) {
                updates.path = buildMaterializedPath(
                    ...localPathIds.map((localId) =>
                        personalIdByLocalIds.get(localId),
                    ),
                )
            }

            const toCreate = {
                ...updates,
                personalList: assocPersonalList?.id ?? null,
                linkTarget: linkedPersonalList?.id ?? null,
                parentListId: parentPersonalList?.id ?? ROOT_NODE_PARENT_ID,
            }
            await storageUtils.create('personalListTree', toCreate)

            await contentSharingHandlers.processCreatedListTree({
                ...contentSharingHandlerDependencies,
                personalListTree: toCreate,
            })
        } else if (update.type === PersonalCloudUpdateType.Delete) {
            // Deletes are handled in PersonalCloudUpdateType.ListTreeDelete case
        }
    } else if (update.collection === 'customListDescriptions') {
        if (update.type === PersonalCloudUpdateType.Overwrite) {
            const localListDescription =
                update.object as clientDataTypes.CustomListDescription

            const parentList = await storageUtils.findOne<
                PersonalList & { id: AutoPk }
            >('personalList', {
                localId: localListDescription.listId,
            })

            if (!parentList) {
                return result()
            }

            const existing = await storageUtils.findOne<
                PersonalListDescription & { id: AutoPk }
            >('personalListDescription', { personalList: parentList.id })

            if (existing) {
                await storageUtils.updateById(
                    'personalListDescription',
                    existing.id,
                    { description: localListDescription.description },
                )
            } else {
                await storageUtils.create('personalListDescription', {
                    description: localListDescription.description,
                    personalList: parentList.id,
                })
            }

            await contentSharingHandlers.processModifiedListDescription({
                ...contentSharingHandlerDependencies,
                personalListDescription: {
                    description: localListDescription.description,
                },
                personalListReference: {
                    type: 'personal-list-reference',
                    id: parentList.id,
                },
            })
        } else if (update.type === PersonalCloudUpdateType.Delete) {
            const localListId = update.where.listId

            const parentList = await storageUtils.findOne<
                PersonalList & { id: AutoPk }
            >('personalList', {
                localId: localListId,
            })

            const existing = await storageUtils.findOne(
                'personalListDescription',
                {
                    personalList: parentList.id,
                },
            )

            if (!existing) {
                return result()
            }

            await storageUtils.deleteById(
                'personalListDescription',
                existing.id,
                {
                    listId: localListId,
                },
            )
        }
    } else if (update.collection === 'pageListEntries') {
        if (update.type === PersonalCloudUpdateType.Overwrite) {
            const localListEntry = update.object
            const normalizedPageUrl = localListEntry.pageUrl
            const createdWhen = localListEntry.createdAt.getTime()

            const [{ contentMetadata }, personalList] = await Promise.all([
                storageUtils.findContentMetadataByNormalizedUrl(
                    normalizedPageUrl,
                ),
                storageUtils.findOne<PersonalList & { id: AutoPk }>(
                    'personalList',
                    {
                        localId: localListEntry.listId,
                    },
                ),
            ])
            if (!contentMetadata || !personalList) {
                return result()
            }

            const { created } = await storageUtils.findOrCreate(
                'personalListEntry',
                {
                    personalContentMetadata: contentMetadata.id,
                    personalList: personalList.id,
                    createdWhen: localListEntry.createdAt.getTime(),
                },
            )

            if (created) {
                let contentLocators: PersonalContentLocator[] | undefined
                if (isMemexPageAPdf({ url: normalizedPageUrl })) {
                    contentLocators =
                        await storageUtils.findMany<PersonalContentLocator>(
                            'personalContentLocator',
                            {
                                personalContentMetadata: contentMetadata.id,
                            },
                        )
                }

                // Entries to a page-link list will get their sharedListEntry created via the local followedListEntry collection
                if (personalList.type !== 'page-link') {
                    await contentSharingHandlers.processCreatedListEntry({
                        ...contentSharingHandlerDependencies,
                        personalListReference: {
                            type: 'personal-list-reference',
                            id: personalList.id,
                        },
                        normalizedPageUrl,
                        contentMetadata,
                        contentLocators,
                        createdWhen,
                    })
                }
            }
        } else if (update.type === PersonalCloudUpdateType.Delete) {
            let normalizedPageUrl = update.where.pageUrl as string
            const localListId = update.where.listId

            const [{ contentMetadata }, list] = await Promise.all([
                storageUtils.findContentMetadataByNormalizedUrl(
                    normalizedPageUrl,
                ),
                storageUtils.findOne<PersonalList & IdField>('personalList', {
                    localId: localListId,
                }),
            ])

            if (!list || !contentMetadata) {
                return result()
            }

            const existing = await storageUtils.findOne('personalListEntry', {
                personalContentMetadata: contentMetadata.id,
                personalList: list.id,
            })

            if (!existing) {
                return result()
            }

            await storageUtils.deleteById('personalListEntry', existing.id, {
                pageUrl: normalizedPageUrl,
                listId: localListId,
            })

            await contentSharingHandlers.processDeletedListEntry({
                ...contentSharingHandlerDependencies,
                personalListReference: {
                    type: 'personal-list-reference',
                    id: list.id,
                },
                normalizedPageUrl,
                contentMetadata: contentMetadata,
            })
        }
    } else if (update.collection === 'sharedListMetadata') {
        if (update.type === PersonalCloudUpdateType.Overwrite) {
            const metadata = update.object

            const personalList = await storageUtils.findOne<
                PersonalList & { id: AutoPk }
            >('personalList', {
                localId: metadata.localId,
            })
            if (!personalList) {
                return result()
            }
            const listShare: Omit<
                PersonalListShare,
                'createdWhen' | 'updatedWhen'
            > & { personalList: AutoPk } = {
                personalList: personalList.id,
                remoteId: metadata.remoteId,
                private: metadata.private ?? false,
            }

            const existing = await storageUtils.findOne<
                PersonalListShare & IdField
            >('personalListShare', {
                personalList: personalList.id,
            })
            if (existing) {
                await storageUtils.updateById(
                    'personalListShare',
                    existing.id,
                    listShare,
                )

                await contentSharingHandlers.processModifiedListShare({
                    ...contentSharingHandlerDependencies,
                    oldValue: existing,
                    newValue: listShare,
                })
            } else {
                await storageUtils.create('personalListShare', listShare)
                const listDescription =
                    await storageUtils.findOne<PersonalListDescription>(
                        'personalListDescription',
                        { personalList: personalList.id },
                    )

                await contentSharingHandlers.processCreatedListShare({
                    ...contentSharingHandlerDependencies,
                    listShare,
                    listDescription:
                        listDescription != null
                            ? {
                                  description: listDescription.description,
                              }
                            : undefined,
                    personalListReference: {
                        type: 'personal-list-reference',
                        id: personalList.id,
                    },
                    personalList,
                })
            }
        } else if (update.type === PersonalCloudUpdateType.Delete) {
            const localListId = update.where.localId as string

            const list = await storageUtils.findOne('personalList', {
                localId: localListId,
            })
            if (!list) {
                return result()
            }
            const existing = await storageUtils.findOne('personalListShare', {
                personalList: list.id,
            })
            if (!existing) {
                return result()
            }

            await storageUtils.deleteById('personalListShare', existing.id, {
                localId: localListId,
            })
            await contentSharingHandlers.processDeletedListShare({
                ...contentSharingHandlerDependencies,
            })
        }
    } else if (update.collection === 'followedList') {
        if (update.type === PersonalCloudUpdateType.Overwrite) {
            const followedList = update.object
            // Only page-link followedLists are currently supported in sync
            if (followedList.type !== 'page-link') {
                return result()
            }

            const personalFollowedList: Omit<
                PersonalFollowedList,
                'createdWhen' | 'updatedWhen'
            > = {
                sharedList: followedList.sharedList,
                type: followedList.type ?? null,
            }

            const sharedList: (SharedList & { creator: AutoPk }) | null =
                await params.storageManager
                    .collection('sharedList')
                    .findObject({
                        id: maybeInt(personalFollowedList.sharedList),
                    })
            if (!sharedList) {
                return result()
            }

            await storageUtils.findOrCreate(
                'personalFollowedList',
                {
                    sharedList: personalFollowedList.sharedList,
                },
                personalFollowedList,
            )
        } else if (update.type === PersonalCloudUpdateType.Delete) {
            const sharedList = update.where.sharedList as string

            const existing = await storageUtils.findOne(
                'personalFollowedList',
                { sharedList },
            )
            // Only page-link followedLists are currently supported in sync
            if (!existing || existing.type !== 'page-link') {
                return result()
            }

            await storageUtils.deleteById('personalFollowedList', existing.id, {
                sharedList,
            })
        }
    } else if (update.collection === 'followedListEntry') {
        if (update.type === PersonalCloudUpdateType.Overwrite) {
            const followedListEntry = update.object

            const personalFollowedList =
                await storageUtils.findOne<PersonalFollowedList>(
                    'personalFollowedList',
                    {
                        sharedList: followedListEntry.followedList,
                    },
                )

            // Only page-link followedLists are currently supported in sync
            if (personalFollowedList?.type !== 'page-link') {
                return result()
            }

            const [{ contentMetadata }, personalListShare] = await Promise.all([
                storageUtils.findContentMetadataByNormalizedUrl(
                    followedListEntry.normalizedPageUrl,
                ),
                storageUtils.findOne<
                    PersonalListShare & { personalList: AutoPk }
                >('personalListShare', {
                    remoteId: followedListEntry.followedList,
                }),
            ])

            if (!contentMetadata || !personalListShare) {
                return result()
            }

            let contentLocators: PersonalContentLocator[] | undefined
            if (isMemexPageAPdf({ url: followedListEntry.normalizedPageUrl })) {
                contentLocators =
                    await storageUtils.findMany<PersonalContentLocator>(
                        'personalContentLocator',
                        {
                            personalContentMetadata: contentMetadata.id,
                        },
                    )
            }

            await contentSharingHandlers.processCreatedListEntry({
                ...contentSharingHandlerDependencies,
                personalListReference: {
                    type: 'personal-list-reference',
                    id: personalListShare.personalList,
                },
                normalizedPageUrl: followedListEntry.normalizedPageUrl,
                remoteListEntryId: followedListEntry.sharedListEntry,
                createdWhen: followedListEntry.createdWhen,
                contentMetadata,
                contentLocators,
            })
        } else if (update.type === PersonalCloudUpdateType.Delete) {
            // TODO: Ensure cloud data deletion will be covered by other cases
        }
    } else if (update.collection === 'templates') {
        if (update.type === PersonalCloudUpdateType.Overwrite) {
            const template = update.object
            const updates = {
                outputFormat: template.outputFormat ?? null,
                isFavourite: template.isFavourite,
                title: template.title,
                localId: template.id,
                order: template.order ?? null,
                code: template.code,
            }

            const existing = await storageUtils.findOne(
                'personalTextTemplate',
                { localId: template.id },
            )
            if (existing) {
                await storageUtils.updateById(
                    'personalTextTemplate',
                    existing.id,
                    updates,
                )
            } else {
                await storageUtils.create('personalTextTemplate', updates)
            }
        } else if (update.type === PersonalCloudUpdateType.Delete) {
            const localId = update.where.id
            const existing = await storageUtils.findOne(
                'personalTextTemplate',
                { localId },
            )
            if (!existing) {
                return result()
            }
            await storageUtils.deleteById('personalTextTemplate', existing.id, {
                id: localId,
            })
        }
    } else if (update.collection === 'settings') {
        if (update.type === PersonalCloudUpdateType.Overwrite) {
            const setting = update.object
            const updates = {
                name: setting.key,
                value: setting.value,
            }
            const existing = await storageUtils.findOne(
                'personalMemexSetting',
                {
                    name: setting.key,
                },
            )
            if (existing) {
                await storageUtils.updateById(
                    'personalMemexSetting',
                    existing.id,
                    updates,
                )
            } else {
                await storageUtils.create('personalMemexSetting', updates)
            }
        } else if (update.type === PersonalCloudUpdateType.Delete) {
            const name = update.where.key
            const existing = await storageUtils.findOne(
                'personalMemexSetting',
                {
                    name,
                },
            )
            if (!existing) {
                return result()
            }
            await storageUtils.deleteById('personalMemexSetting', existing.id, {
                key: name,
            })
        }
    }

    return result()
}

function ensureDateFields(object: any, fields: string[]) {
    for (const field of fields) {
        if (typeof object[field] === 'string') {
            object[field] = new Date(object[field])
        }
    }
}

function preprocessUpdate(update: PersonalCloudUpdatePush) {
    if (update.type !== PersonalCloudUpdateType.Overwrite) {
        return
    }

    const dateFields = DATE_FIELDS[update.collection] ?? []
    ensureDateFields(update.object, dateFields)
}
