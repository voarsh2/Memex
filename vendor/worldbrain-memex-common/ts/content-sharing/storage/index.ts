import orderBy from 'lodash/orderBy'
import { OperationBatch } from '@worldbrain/storex/ts'
import {
    StorageModule,
    StorageModuleConstructorArgs,
    StorageModuleConfig,
} from '@worldbrain/storex-pattern-modules/ts'
import { AutoPk, IdField } from '../../storage/types'
import { UserReference } from '../../web-interface/types/users'
import { fingerprintsEqual, isMemexPageAPdf } from '../../page-indexing/utils'
import {
    GetAnnotationListEntriesElement,
    GetAnnotationListEntriesResult,
    GetAnnotationsResult,
    GetListTreeRolesResult,
    GetListTreeRoleParams,
    RetrieveListResult,
} from './types'
import {
    idFromAutoPkReference,
    autoPkReferenceFromLinkId,
    augmentObjectWithReferences,
    ObjectWithReferences,
} from '../../storage/references'
import * as types from '../types'
import { CONTENT_SHARING_STORAGE_COLLECTIONS } from './collections'
import { CONTENT_SHARING_OPERATIONS } from './operations'
import { CONTENT_SHARING_STORAGE_ACCESS_RULES } from './access-rules'
import { ANNOTATION_LIST_ENTRY_ORDER } from './constants'
import {
    mapByChunk,
    forEachChunkAsync,
    fetchInChunks,
} from '../../storage/utils'
import {
    ContentFingerprint,
    LocationSchemeType,
} from '../../personal-cloud/storage/types'
import flatten from 'lodash/flatten'
import { maybeInt } from '../../utils/conversion'
import type {
    PersonalList,
    PersonalListShare,
    PersonalMemexSetting,
} from '../../web-interface/types/storex-generated/personal-cloud'
import { stringifyListMemberIds } from './utils'
import { LIST_EMAIL_INVITE_VALIDITY_MS } from '../constants'
import { buildMaterializedPath, extractMaterializedPathIds } from '../utils'
import { ROOT_NODE_PARENT_ID } from '../tree-utils'
import { moveTree } from './move-tree'
import { SYNCED_SETTING_KEYS } from '../../synced-settings/constants'
import {
    insertOrderedItemBeforeIndex,
    pushOrderedItem,
} from '../../utils/item-ordering'

type SharedAnnotation = types.SharedAnnotation & {
    reference: types.SharedAnnotationReference
    creator: UserReference
    linkId: string
}

type SharedListTree = types.SharedListTree & {
    id: AutoPk
    parentListId: AutoPk | null
    sharedList: AutoPk | null
    linkTarget: AutoPk | null
}

export default class ContentSharingStorage extends StorageModule {
    constructor(
        private options: StorageModuleConstructorArgs & {
            autoPkType: 'number' | 'string'
        },
    ) {
        super(options)
    }

    getConfig = (): StorageModuleConfig => ({
        collections: CONTENT_SHARING_STORAGE_COLLECTIONS(),
        operations: CONTENT_SHARING_OPERATIONS,
        accessRules: CONTENT_SHARING_STORAGE_ACCESS_RULES,
    })

    getSharedListLinkID(reference: types.SharedListReference): string {
        const id = reference.id
        return typeof id === 'string' ? id : id.toString()
    }

    getSharedListReferenceFromLinkID(id: string): types.SharedListReference {
        return { type: 'shared-list-reference', id }
    }

    getSharedPageInfoLinkID(reference: types.SharedPageInfoReference): string {
        const id = reference.id
        return typeof id === 'string' ? id : id.toString()
    }

    getSharedPageInfoReferenceFromLinkID(
        id: string,
    ): types.SharedPageInfoReference {
        return this._referenceFromLinkId('shared-page-info-reference', id)
    }

    getSharedAnnotationLinkID(
        reference: types.SharedAnnotationReference,
    ): string {
        const id = reference.id
        return typeof id === 'string' ? id : id.toString()
    }

    getSharedAnnotationReferenceFromLinkID(
        id: string | number,
    ): types.SharedAnnotationReference {
        return { type: 'shared-annotation-reference', id }
    }

    async createSharedList(options: {
        listReference?: types.SharedListReference
        listData: Omit<types.SharedList, 'createdWhen' | 'updatedWhen'>
        userReference: UserReference
    }): Promise<types.SharedListReference> {
        const sharedList = // Using the storage manager due to a bug with the inclusion of the ID
            // in storage module operation rendering
            (
                await this.options.storageManager.operation(
                    'createObject',
                    'sharedList',
                    {
                        ...(options.listReference
                            ? {
                                  id: options.listReference.id,
                              }
                            : {}),
                        ...options.listData,
                        creator: options.userReference.id,
                        createdWhen: '$now',
                        updatedWhen: '$now',
                        description: options.listData.description ?? null,
                    },
                )
            ).object
        const reference: types.SharedListReference = {
            type: 'shared-list-reference',
            id: sharedList.id,
        }
        return reference
    }

    async createListEntries(options: {
        listReference: types.SharedListReference
        listEntries: Array<
            Omit<types.SharedListEntry, 'createdWhen' | 'updatedWhen'> & {
                createdWhen?: number | '$now'
                reference?: types.SharedListEntryReference
            }
        >
        userReference: UserReference
        ensurePageInfoExists?: boolean
    }) {
        const existingListEntries = await mapByChunk(
            options.listEntries,
            (entryChunk) =>
                this.getListEntriesByListAndUrls({
                    listReference: options.listReference,
                    normalizedPageUrls: entryChunk.map(
                        (entry) => entry.normalizedUrl,
                    ),
                }),
        )

        const existingEntrySet = new Set<string>(
            existingListEntries.map((entry) => entry.normalizedUrl),
        )
        const newListEntries = options.listEntries.filter(
            (entry) => !existingEntrySet.has(entry.normalizedUrl),
        )

        if (options.ensurePageInfoExists) {
            await forEachChunkAsync(newListEntries, async (entryChunk) => {
                await Promise.all(
                    entryChunk.map((entry) =>
                        this.ensurePageInfo({
                            creatorReference: options.userReference,
                            pageInfo: {
                                normalizedUrl: entry.normalizedUrl,
                                originalUrl: entry.originalUrl,
                                fullTitle: entry.entryTitle,
                            },
                        }),
                    ),
                )
            })
        }

        const entryIds = await this.operation('createListEntries', {
            batch: newListEntries.map(({ reference, ...entry }) => ({
                placeholder: entry.normalizedUrl,
                operation: 'createObject',
                collection: 'sharedListEntry',
                args: {
                    ...(reference
                        ? {
                              id: reference.id,
                          }
                        : {}),
                    sharedList: this._idFromReference(options.listReference),
                    creator: options.userReference.id,
                    createdWhen: '$now', // may be overwritten by entry content
                    updatedWhen: entry.createdWhen ?? '$now',
                    ...entry,
                },
            })),
        })

        return entryIds
    }

    async updateListEntry(options: {
        listEntryReference: types.SharedListEntryReference
        now?: number
    }): Promise<void> {
        await this.operation('updateListEntryTimestamp', {
            id: options.listEntryReference.id,
            updatedWhen: options.now ?? Date.now(),
        })
    }

    async removeListEntries(options: {
        listReference: types.SharedListReference
        normalizedUrl: string
    }) {
        const entries: Array<{ id: string | number }> = await this.operation(
            'findListEntriesByUrl',
            {
                sharedList: this._idFromReference(options.listReference),
                normalizedUrl: options.normalizedUrl,
            },
        )
        const ids = entries.map((entry) => entry.id)
        if (!ids.length) {
            return
        }
        await mapByChunk(ids, (idChunk) =>
            this.operation('deleteListEntriesByIds', { ids: idChunk }),
        )
    }

    private indexLocatorsByNormalizedUrl = <
        T extends types.SharedContentLocator,
    >(
        locators: T[],
    ): Map<string, T[]> => {
        const res = new Map<string, T[]>()
        for (const locator of locators) {
            const prev = res.get(locator.normalizedUrl) ?? []
            res.set(locator.normalizedUrl, [...prev, locator])
        }
        return res
    }

    async getSharedList(listReference: types.SharedListReference) {
        const id = this._idFromReference(listReference)
        const rawSharedList = await this.operation('findListByID', { id })
        if (!rawSharedList) {
            return null
        }
        const listRelations = {
            creator: 'user-reference' as UserReference['type'],
        }
        const sharedList = augmentObjectWithReferences<
            types.SharedList,
            types.SharedListReference,
            typeof listRelations
        >(rawSharedList, 'shared-list-reference', listRelations)
        return sharedList
    }

    async getSharedLists(listReferences: types.SharedListReference[]) {
        const rawSharedLists: Array<types.SharedList & { creator: AutoPk }> =
            await this.operation('findListsByIDs', {
                ids: listReferences.map((ref) => ref.id),
            })
        const listRelations = {
            creator: 'user-reference' as UserReference['type'],
        }
        return rawSharedLists.map((list) =>
            augmentObjectWithReferences<
                types.SharedList,
                types.SharedListReference,
                typeof listRelations
            >(list, 'shared-list-reference', listRelations),
        )
    }

    async getSharedUploadListLocators(
        sharedListReference: types.SharedListReference,
    ): Promise<
        Array<
            types.SharedContentLocator & {
                creator: AutoPk
                sharedList: AutoPk | null
            }
        >
    > {
        return this.operation('findLocatorsInListByLocationScheme', {
            sharedList: sharedListReference.id,
            scheme: LocationSchemeType.UploadStorage,
        })
    }

    /**
     * NOTE: This method resolves all underlying PDF URLs, including those for uploaded PDFs,
     *  making it available on the `sourceUrl` prop.
     */
    async getSharedListEntries(
        sharedList: Pick<RetrieveListResult['sharedList'], 'reference'>,
        options?: {
            getUploadedPdfUrl?: (uploadId: string) => Promise<string>
            fetchSingleEntry?: types.SharedListEntryReference
            maxEntryCount?: number
        },
    ) {
        let rawEntries: Array<
            types.SharedListEntry & {
                sharedList: AutoPk
                creator: AutoPk
            }
        >
        if (options?.fetchSingleEntry) {
            const entry = await this.operation('findListEntryByListAndId', {
                sharedList: sharedList.reference.id,
                id: this._idFromReference(options.fetchSingleEntry),
            })
            rawEntries = entry ? [entry] : []
        } else {
            rawEntries = await this.operation(
                options?.maxEntryCount
                    ? 'findListEntriesByListPaginated'
                    : 'findListEntriesByList',
                {
                    sharedListID: sharedList.reference.id,
                    from: Date.now(),
                    limit: options.maxEntryCount ?? 100,
                },
            )
        }

        // TODO: This is only here as sorting doesn't seem to be working on storex-backend-firestore
        rawEntries = rawEntries.sort(
            (a, b) =>
                (b.updatedWhen ?? b.createdWhen) -
                (a.updatedWhen ?? a.createdWhen),
        )

        const entryRelations = {
            sharedList:
                'shared-list-reference' as types.SharedListReference['type'],
            creator: 'user-reference' as UserReference['type'],
        }

        const rawLocators = await this.operation('findLocatorsInList', {
            sharedList: sharedList.reference.id,
        })
        const locatorsByNormalizedUrl =
            this.indexLocatorsByNormalizedUrl(rawLocators)

        const entries: Array<
            ObjectWithReferences<
                types.SharedListEntry & {
                    sourceUrl: string
                },
                types.SharedListEntryReference,
                typeof entryRelations
            >
        > = []

        for (const entry of rawEntries) {
            let sourceUrl = entry.originalUrl
            if (isMemexPageAPdf({ url: sourceUrl })) {
                const entryLocators =
                    locatorsByNormalizedUrl.get(entry.normalizedUrl) ?? []
                const [firstLocator] = entryLocators
                sourceUrl = firstLocator?.originalUrl ?? entry.originalUrl
                const uploadLocator = entryLocators.find(
                    (loc) =>
                        loc.locationScheme === LocationSchemeType.UploadStorage,
                )

                // Resolve temporary downloadable URL for uploaded PDF
                if (uploadLocator && options.getUploadedPdfUrl) {
                    const uploadId = uploadLocator.location
                    sourceUrl = await options.getUploadedPdfUrl(uploadId)
                }
            }

            entries.push(
                augmentObjectWithReferences(
                    { ...entry, sourceUrl },
                    'shared-list-entry-reference',
                    entryRelations,
                ),
            )
        }

        return entries
    }

    async createSharedListTree(params: {
        userReference: UserReference
        listReference: types.SharedListReference
        parentListReference?: types.SharedListReference
        data: Omit<types.SharedListTree, 'createdWhen' | 'updatedWhen'>
        isLink?: boolean
        now?: number
    }): Promise<types.SharedListTreeReference> {
        const { object } = await this.operation('createSharedListTree', {
            path: params.data.path ?? null,
            order: params.data.order,
            creator: params.userReference.id,
            linkTarget: params.isLink ? params.listReference.id : null,
            sharedList: params.isLink ? null : params.listReference.id,
            parentListId: params.parentListReference?.id ?? ROOT_NODE_PARENT_ID,
            createdWhen: params.now ?? '$now',
            updatedWhen: params.now ?? '$now',
        })

        return { type: 'shared-list-tree-reference', id: object.id }
    }

    async updateSharedListTreeOrder(params: {
        listReference: types.SharedListReference
        updatedWhen?: number
        order: number
    }): Promise<void> {
        await this.operation('updateSharedListTreeOrder', {
            sharedList: params.listReference.id,
            order: params.order,
            updatedWhen: params.updatedWhen ?? Date.now(),
        })
    }

    async moveSharedListTree(params: {
        listReference: types.SharedListReference
        parentListReference: types.SharedListReference | null
        userReference: UserReference
        now?: number
    }): Promise<void> {
        const batch: OperationBatch = []
        await moveTree<SharedListTree>({
            nodeId: params.listReference.id,
            newParentNodeId: params.parentListReference?.id ?? null,
            selectNodeId: (node) => node.sharedList ?? node.linkTarget,
            selectNodeParentId: (node) => node.parentListId,
            retrieveNode: async (listId) =>
                this.getListTree({
                    listReference: {
                        type: 'shared-list-reference',
                        id: listId,
                    },
                }),
            createNode: async (listId, parentNode) => {
                const isLink = false // TODO: How do I support links here?

                const siblingListTrees = await this.getListTreeChildren({
                    listReference: {
                        type: 'shared-list-reference',
                        id:
                            parentNode == null
                                ? ROOT_NODE_PARENT_ID
                                : parentNode.sharedList,
                    },
                })
                const items = siblingListTrees.map((node) => ({
                    id: node.id,
                    key: node.order,
                }))
                const order =
                    items.length > 0
                        ? insertOrderedItemBeforeIndex(items, '', 0).create.key
                        : pushOrderedItem(items, '').create.key

                const path =
                    parentNode != null
                        ? buildMaterializedPath(
                              ...extractMaterializedPathIds(
                                  parentNode.path,
                                  'string',
                              ),
                              parentNode.sharedList,
                          )
                        : null
                const sharedListTreeRef = await this.createSharedListTree({
                    listReference: {
                        type: 'shared-list-reference',
                        id: listId,
                    },
                    parentListReference:
                        parentNode != null
                            ? {
                                  type: 'shared-list-reference',
                                  id: parentNode.sharedList,
                              }
                            : undefined,
                    userReference: params.userReference,
                    data: { order, path },
                    now: params.now,
                    isLink,
                })
                return {
                    id: sharedListTreeRef.id,
                    path,
                    order,
                    linkTarget: isLink ? listId : null,
                    sharedList: isLink ? null : listId,
                    parentListId: parentNode?.sharedList ?? ROOT_NODE_PARENT_ID,
                    createdWhen: params.now,
                    updatedWhen: params.now,
                }
            },
            getChildrenOfNode: (node) =>
                this.getListTreeChildren({
                    listReference: {
                        type: 'shared-list-reference',
                        id: node.sharedList,
                    },
                }),
            isNodeALeaf: (node) => node.linkTarget != null,
            updateNodesParent: (node, parentNode) => {
                node.parentListId =
                    parentNode?.sharedList ?? ROOT_NODE_PARENT_ID
                node.path =
                    parentNode != null
                        ? buildMaterializedPath(
                              ...extractMaterializedPathIds(
                                  parentNode.path ?? '',
                                  'string',
                              ),
                              parentNode.sharedList,
                          )
                        : null
                batch.push({
                    operation: 'updateObjects',
                    collection: 'sharedListTree',
                    where: { id: node.id },
                    updates: {
                        path: node.path,
                        parentListId: node.parentListId,
                        updatedWhen: params?.now ?? Date.now(),
                    },
                })
            },
            assertSuitableParent: (node) => {
                if (node?.linkTarget != null) {
                    throw new Error(
                        'Cannot move a list tree node to be a child of a link target node',
                    )
                }
            },
        })

        await this.options.storageManager.operation('executeBatch', batch)
    }

    async deleteSharedListTree(params: {
        listReference: types.SharedListReference
    }): Promise<void> {
        await this.operation('deleteSharedListTree', {
            sharedList: params.listReference.id,
        })
    }

    async createListEmailInvite(params: {
        email: string
        roleID: types.SharedListRoleID
        listReference: types.SharedListReference
        now?: number
    }): Promise<{ keyString: string }> {
        const { keyString } = await this.createListKey({
            now: params.now,
            listReference: params.listReference,
            key: {
                disabled: false,
                singleUse: true,
                roleID: params.roleID,
                expiresWhen:
                    (params.now ?? Date.now()) + LIST_EMAIL_INVITE_VALIDITY_MS,
            },
        })
        await this.operation('createListEmailInvite', {
            email: params.email,
            sharedList: params.listReference.id,
            createdWhen: params.now ?? '$now',
            sharedListKey: keyString,
            user: null,
            acceptedWhen: null,
        })

        return { keyString }
    }

    async getListInviteById(
        reference: types.SharedListEmailInviteReference,
    ): Promise<(types.SharedListEmailInvite & { id: AutoPk }) | null> {
        const invite = await this.operation('findListEmailInvite', {
            id: reference.id,
        })
        return invite ?? null
    }

    async getListInvitesByList(
        listReference: types.SharedListReference,
    ): Promise<
        Array<
            types.SharedListEmailInvite & {
                id: AutoPk
                sharedList: AutoPk
                sharedListKey: AutoPk
            }
        >
    > {
        const invites = await this.operation('findListEmailInvitesByList', {
            listId: listReference.id,
        })
        return invites
    }

    async getListInviteByKey(
        reference: types.SharedListKeyReference,
    ): Promise<
        | (types.SharedListEmailInvite & { id: AutoPk; sharedList: AutoPk })
        | null
    > {
        const invite = await this.operation('findListEmailInviteByKey', {
            key: reference.id,
        })
        return invite ?? null
    }

    // NOTE: This is not used - see processListKey for where the email invite gets accepted
    async acceptListInvite(params: {
        acceptedWhen: number
        key: types.SharedListKey
        userReference: UserReference
        invite: types.SharedListEmailInvite & { sharedList: AutoPk; id: AutoPk }
    }): Promise<void> {
        await this.createListRole({
            now: params.acceptedWhen,
            roleID: params.key.roleID,
            userReference: params.userReference,
            listReference: {
                type: 'shared-list-reference',
                id: params.invite.sharedList,
            },
        })

        await this.operation('updateListEmailInviteAcceptance', {
            id: params.invite.id,
            user: params.userReference.id,
            acceptedWhen: params.acceptedWhen,
        })

        // Delete any invite keys with the email of the accepted invite - in case there's expired invites
        const emailInvitesToDeleteKeysFor: Array<
            types.SharedListEmailInvite & { id: AutoPk; sharedListKey: AutoPk }
        > = await this.operation('findListEmailInvitesByEmail', {
            email: params.invite.email,
            sharedList: params.invite.sharedList,
        })
        await this.operation('deleteListKeys', {
            ids: emailInvitesToDeleteKeysFor.map((invite) => invite.id),
            sharedList: params.invite.sharedList,
        })
    }

    async deleteListInvite(params: {
        keyString: string
        listReference: types.SharedListReference
        inviteReference: types.SharedListEmailInviteReference
    }): Promise<void> {
        await this.operation('deleteListEmailInvite', {
            id: params.inviteReference.id,
        })
        await this.deleteListKey({
            keyString: params.keyString,
            listReference: params.listReference,
        })
    }

    async retrieveList(
        listReference: types.SharedListReference,
        options?: {
            fetchSingleEntry?: types.SharedListEntryReference
            maxEntryCount?: number
        },
    ): Promise<RetrieveListResult> {
        const sharedList = await this.getSharedList(listReference)
        const entries = await this.getSharedListEntries(sharedList, options)
        return {
            entries,
            sharedList,
            sharedListTree: null,
            creator: sharedList.creator,
        }
    }

    async updateListDescription(
        listReference: types.SharedListReference,
        newDescription: string,
    ): Promise<void> {
        await this.operation('updateListDescription', {
            id: this._idFromReference(listReference),
            newDescription,
        })
    }

    async updateListTitle(
        listReference: types.SharedListReference,
        newTitle: string,
    ): Promise<void> {
        await this.operation('updateListTitle', {
            id: this._idFromReference(listReference),
            newTitle,
        })
    }

    async updateListPrivacy(
        listReference: types.SharedListReference,
        isPrivateList: boolean,
    ): Promise<void> {
        await this.operation('updateListPrivacy', {
            id: this._idFromReference(listReference),
            isPrivateList,
        })
    }

    async getListByReference(reference: types.SharedListReference) {
        const retrievedList = await this.operation('findListByID', {
            id: maybeInt(reference.id),
        })
        const relations = {
            creator: 'user-reference' as UserReference['type'],
        }
        return augmentObjectWithReferences<
            types.SharedList,
            types.SharedListReference,
            typeof relations
        >(retrievedList, 'shared-list-reference', relations)
    }

    async getListsByReferences(references: types.SharedListReference[]) {
        const retrievedLists = await mapByChunk(references, (referenceChunk) =>
            this.operation('findListsByIDs', {
                ids: referenceChunk.map((ref) => ref.id),
            }),
        )

        const relations = {
            creator: 'user-reference' as UserReference['type'],
        }
        return retrievedLists.map((retrievedList) =>
            augmentObjectWithReferences<
                types.SharedList,
                types.SharedListReference,
                typeof relations
            >(retrievedList, 'shared-list-reference', relations),
        )
    }

    async getListKeysByListReferences(references: types.SharedListReference[]) {
        const retrievedLists = await mapByChunk(references, (referenceChunk) =>
            this.operation('findKeysByLists', {
                sharedLists: referenceChunk.map((ref) => ref.id),
            }),
        )

        const relations = {
            sharedList:
                'shared-list-reference' as types.SharedListReference['type'],
        }
        return retrievedLists.map((retrievedList) =>
            augmentObjectWithReferences<
                types.SharedListKey,
                types.SharedListKeyReference,
                typeof relations
            >(retrievedList, 'shared-list-key-reference', relations),
        )
    }

    async deleteListByReference(
        reference: types.SharedListReference,
    ): Promise<void> {
        const sharedListId = maybeInt(reference.id)
        const { storageManager } = this.options

        const sharedList: types.SharedList & {
            creator: AutoPk
        } = await storageManager
            .collection('sharedList')
            .findObject({ id: sharedListId })
        if (!sharedList) {
            throw new Error(
                `Could not find sharedList to delete: ${reference.id}`,
            )
        }

        const sharedListEntries: IdField[] = await storageManager
            .collection('sharedListEntry')
            .findObjects({ sharedList: sharedListId })
        const sharedAnnotListEntries: IdField[] = await storageManager
            .collection('sharedAnnotationListEntry')
            .findObjects({ sharedList: sharedListId })
        const sharedListKeys: IdField[] = await storageManager
            .collection('sharedListKey')
            .findObjects({ sharedList: sharedListId })

        const roles = await this.getListRoles({ baseListReference: reference })
        const listMemberIds = roles.map((role) => maybeInt(role.user.id))

        // TODO: ideally I'd like to do this all in an `executeBatch` operation, though
        //  doing it that way didn't work. Resulted in obscure type errors accessing props on
        //  undefined in Dexie object cleaning logic in tests and less clear errors in Firestore backend.
        //  Thinking maybe deleteObjects doesn't work properly in executeBatch?
        await this.options.storageManager.operation(
            'deleteObjects',
            'sharedListRole',
            { sharedList: sharedListId, user: { $in: listMemberIds } },
        )
        for (const user of listMemberIds) {
            await this.options.storageManager.operation(
                'deleteObjects',
                'sharedListRoleByUser',
                { sharedList: sharedListId, user },
            )
        }
        await this.options.storageManager.operation(
            'deleteObjects',
            'sharedListEntry',
            { id: { $in: sharedListEntries.map((entry) => entry.id) } },
        )
        await this.options.storageManager.operation(
            'deleteObjects',
            'sharedAnnotationListEntry',
            { id: { $in: sharedAnnotListEntries.map((entry) => entry.id) } },
        )
        await this.options.storageManager.operation(
            'deleteObjects',
            'sharedListKey',
            {
                id: { $in: sharedListKeys.map((key) => key.id) },
                sharedList: sharedListId,
            },
        )
        await this.options.storageManager.operation(
            'deleteObject',
            'sharedList',
            { id: sharedListId },
        )

        // Create sharedListDeleteAction to trigger deletion of all list member data
        await this.operation('createSharedListDeleteAction', {
            ...stringifyListMemberIds([sharedList.creator, ...listMemberIds]),
            sharedList: sharedListId,
        })
    }

    async getListKeysByKeyReferences(
        references: types.SharedListKeyReference[],
        listReference: types.SharedListReference,
    ): Promise<Array<types.SharedListKey & { id: AutoPk }>> {
        const retrievedKeys = await mapByChunk<
            types.SharedListKeyReference,
            types.SharedListKey & { id: AutoPk }
        >(references, (referenceChunk) =>
            this.operation('findKeys', {
                ids: referenceChunk.map((ref) => ref.id),
                sharedList: listReference.id,
            }),
        )
        return retrievedKeys
    }

    async getListKeyByKeyReference(
        reference: types.SharedListKeyReference,
        listReference: types.SharedListReference,
    ): Promise<(types.SharedListKey & { id: AutoPk }) | null> {
        const key: types.SharedListKey & {
            id: AutoPk
        } = await this.operation('findKey', {
            id: reference.id,
            sharedList: listReference.id,
        })
        return key ?? null
    }

    async getUserPersonalListBySharedListRef(params: {
        listReference: types.SharedListReference
        userReference: UserReference
    }): Promise<PersonalList | null> {
        const personalListShare: PersonalListShare & {
            personalList: AutoPk
        } = await this.options.storageManager
            .collection('personalListShare')
            .findObject({
                user: params.userReference.id,
                remoteId: params.listReference.id,
            })
        if (!personalListShare) {
            return null
        }

        const personalList: PersonalList = await this.options.storageManager
            .collection('personalList')
            .findObject({
                user: params.userReference.id,
                id: personalListShare.personalList,
            })
        if (personalList?.localId == null) {
            return null
        }
        return personalList
    }

    async getListEntryByReference(reference: types.SharedListEntryReference) {
        const retrievedEntry = await this.operation('findListEntryById', {
            id: reference.id,
        })
        return this._prepareRetrievedListEntry(retrievedEntry)
    }

    async getListEntryByListAndUrl(params: {
        listReference: types.SharedListReference
        normalizedPageUrl: string
    }) {
        const retrievedEntry = await this.operation('findListEntryByUrl', {
            sharedList: params.listReference.id,
            normalizedUrl: params.normalizedPageUrl,
        })
        return this._prepareRetrievedListEntry(retrievedEntry)
    }

    async getListEntriesByListAndUrls(params: {
        listReference: types.SharedListReference
        normalizedPageUrls: string[]
    }): Promise<
        ObjectWithReferences<
            types.SharedListEntry,
            types.SharedListEntryReference,
            {}
        >[]
    > {
        const retrievedEntries = await this.operation('findListEntriesByUrls', {
            sharedList: params.listReference.id,
            normalizedUrls: params.normalizedPageUrls,
        })
        return retrievedEntries.map(this._prepareRetrievedListEntry)
    }

    async getListEntriesByList(params: {
        listReference: types.SharedListReference
        from?: number
        limit?: number
    }): Promise<
        ObjectWithReferences<
            types.SharedListEntry,
            types.SharedListEntryReference,
            { creator: 'user-reference'; sharedList: 'shared-list-reference' }
        >[]
    > {
        let op = 'findListEntriesByList'
        if (params.from && params.limit) {
            op = 'findListEntriesByListPaginated'
        } else if (params.from) {
            op = 'findListEntriesByListAfterTime'
        }
        const retrievedEntries = await this.operation(op, {
            sharedListID: params.listReference.id,
            from: params.from,
            limit: params.limit,
        })
        return retrievedEntries.map(this._prepareRetrievedListEntry)
    }

    _prepareRetrievedListEntry = (retrievedEntry: any) => {
        const relations = {
            sharedList:
                'shared-list-reference' as types.SharedListReference['type'],
            creator: 'user-reference' as UserReference['type'],
        }
        return augmentObjectWithReferences<
            types.SharedListEntry,
            types.SharedListEntryReference,
            typeof relations
        >(retrievedEntry, 'shared-list-entry-reference', relations)
    }

    async getAnnotationEntryByReference(
        reference: types.SharedAnnotationListEntryReference,
    ) {
        const retrievedEntry = await this.operation('findAnnotationEntryById', {
            id: reference.id,
        })
        const relations = {
            sharedList:
                'shared-list-reference' as types.SharedListReference['type'],
            sharedAnnotation:
                'shared-list-reference' as types.SharedAnnotationReference['type'],
            creator: 'user-reference' as UserReference['type'],
        }
        return augmentObjectWithReferences<
            types.SharedAnnotationListEntry,
            types.SharedAnnotationListEntryReference,
            typeof relations
        >(retrievedEntry, 'shared-annotation-list-entry-reference', relations)
    }

    async getListsByCreator(
        creatorReference: UserReference,
    ): Promise<Array<types.SharedList & { id: AutoPk; creator: AutoPk }>> {
        const creatorId = this._idFromReference(creatorReference)
        return this.operation('findListsByCreator', { creatorId })
    }

    async getListReferencesByCreator(
        creatorReference: UserReference,
    ): Promise<types.SharedListReference[]> {
        const rawSharedLists = await this.getListsByCreator(creatorReference)
        return rawSharedLists.map((rawSharedList) => ({
            id: rawSharedList.id,
            type: 'shared-list-reference',
        }))
    }

    async getRandomUserListEntryForUrl(params: {
        creatorReference: UserReference
        normalizedUrl: string
    }): Promise<{ entry: types.SharedListEntry } | null> {
        const retrievedEntry:
            | null
            | (types.SharedListEntry & {
                  id: number | string
                  creator: number | string
                  sharedList: number | string
              }) = await this.operation('findSingleEntryByUserAndUrl', {
            creator: this._idFromReference(params.creatorReference),
            normalizedUrl: params.normalizedUrl,
        })
        if (!retrievedEntry) {
            return null
        }

        delete retrievedEntry.id
        delete retrievedEntry.creator
        delete retrievedEntry.sharedList
        return { entry: retrievedEntry as types.SharedListEntry }
    }

    async getUserListEntriesForUrl(params: {
        creatorReference: UserReference
        normalizedUrl: string
    }) {
        const retrievedEntries: any[] = await this.operation(
            'findAllEntriesByUserAndUrl',
            {
                creator: params.creatorReference.id,
                normalizedUrl: params.normalizedUrl,
            },
        )
        const relationships = {
            sharedList: 'shared-list-reference',
        }
        return retrievedEntries.map((entry) =>
            augmentObjectWithReferences<
                types.SharedListEntry,
                types.SharedListReference,
                typeof relationships
            >(entry, 'shared-list-reference', relationships),
        )
    }

    async getUserLists(params: { userReference: UserReference }) {
        const creatorLists = await this.operation('findListsByCreator', {
            creatorId: params.userReference.id,
        })
        const roles = await this.operation('findListRolesByUser', {
            user: params.userReference.id,
        })

        type Reason = 'creator' | 'joined'
        const seenLists = new Set<number | string>()
        const lists: Array<{
            listReference: types.SharedListReference
            reason: Reason
        }> = []
        const maybeAdd = (reason: Reason, listId: AutoPk) => {
            if (!seenLists.has(listId)) {
                lists.push({
                    reason,
                    listReference: {
                        type: 'shared-list-reference',
                        id: listId,
                    },
                })
                seenLists.add(listId)
            }
        }

        for (const creatorList of creatorLists) {
            maybeAdd('creator', creatorList.id)
        }
        for (const role of roles) {
            maybeAdd('joined', role.sharedList)
        }
        return lists
    }

    async createPageInfo(params: {
        pageInfo: Omit<types.SharedPageInfo, 'createdWhen' | 'updatedWhen'>
        creatorReference: UserReference
    }): Promise<types.SharedPageInfoReference> {
        const pageInfo = (
            await this.operation('createPageInfo', {
                ...params.pageInfo,
                createdWhen: '$now',
                updatedWhen: '$now',
                creator: this._idFromReference(params.creatorReference),
            })
        ).object
        return { type: 'shared-page-info-reference', id: pageInfo.id }
    }

    async ensurePageInfo(params: {
        pageInfo: Omit<types.SharedPageInfo, 'createdWhen' | 'updatedWhen'>
        creatorReference: UserReference
    }) {
        const existing = await this.getPageInfoByCreatorAndUrl({
            normalizedUrl: params.pageInfo.normalizedUrl,
            creatorReference: params.creatorReference,
        })
        if (existing) {
            return existing.reference
        }
        const reference = await this.createPageInfo(params)
        return reference
    }

    async updatePageInfoTitle(params: {
        pageInfo: Pick<types.SharedPageInfo, 'fullTitle'> & IdField
    }) {
        const fullTitle = params.pageInfo.fullTitle?.trim()
        if (!fullTitle?.length) {
            throw new Error(`Cannot set empty title`)
        }
        const existing = await this.getPageInfo({
            type: 'shared-page-info-reference',
            id: params.pageInfo.id,
        })
        if (!existing) {
            throw new Error(`Cannot update title for non-existent page`)
        }
        await this.operation('updatePageInfoTitleById', {
            id: params.pageInfo.id,
            fullTitle,
        })
    }

    async updateListEntryTitle(params: {
        listEntry: Pick<types.SharedListEntry, 'entryTitle'> & IdField
    }) {
        const entryTitle = params.listEntry.entryTitle?.trim()
        if (!entryTitle?.length) {
            throw new Error(`Cannot set empty title`)
        }
        await this.operation('updateListEntryTitle', {
            id: params.listEntry.id,
            entryTitle,
        })
    }

    private async resolveSourceUrlForPDFPageInfo(
        rawPageInfo: types.SharedPageInfo & {
            id: number | string
            creator: number | string
        },
    ): Promise<
        types.SharedPageInfo & {
            id: number | string
            creator: number | string
            sourceUrl: string
        }
    > {
        let sourceUrl = rawPageInfo.originalUrl
        if (isMemexPageAPdf({ url: rawPageInfo.normalizedUrl })) {
            const { locators } = await this.getContentLocatorsByUrl({
                normalizedUrl: rawPageInfo.normalizedUrl,
                creatorReference: {
                    type: 'user-reference',
                    id: rawPageInfo.creator,
                },
            })
            if (locators.length > 0) {
                sourceUrl = locators[0].originalUrl
            }
        }
        return { ...rawPageInfo, sourceUrl }
    }

    async getPageInfo(reference: types.SharedPageInfoReference): Promise<{
        creatorReference: UserReference
        reference: types.SharedPageInfoReference
        pageInfo: types.SharedPageInfo & { sourceUrl: string }
    } | null> {
        const rawPageInfo: types.SharedPageInfo & {
            id: number | string
            creator: number | string
        } = await this.operation('findPageInfoById', {
            id: this._idFromReference(reference),
        })
        return this._preparePageInfoForUser(
            await this.resolveSourceUrlForPDFPageInfo(rawPageInfo),
        )
    }

    async getPageInfoByCreatorAndUrl(params: {
        normalizedUrl: string
        creatorReference: UserReference
    }): Promise<{
        creatorReference: UserReference
        reference: types.SharedPageInfoReference
        pageInfo: types.SharedPageInfo & { sourceUrl: string }
    } | null> {
        const rawPageInfo:
            | null
            | (types.SharedPageInfo & {
                  id: number | string
                  creator: number | string
              }) = await this.operation('findPageInfoByCreatorAndUrl', {
            normalizedUrl: params.normalizedUrl,
            creator: this._idFromReference(params.creatorReference),
        })
        if (!rawPageInfo) {
            return null
        }

        return this._preparePageInfoForUser(
            await this.resolveSourceUrlForPDFPageInfo(rawPageInfo),
        )
    }

    async getPageInfosByCreatorAndUrls(params: {
        normalizedUrls: string[]
        creatorReference: UserReference
    }): Promise<
        Array<{
            reference: types.SharedPageInfoReference
            pageInfo: types.SharedPageInfo
        } | null>
    > {
        const rawPageInfo: Array<
            types.SharedPageInfo & {
                id: number | string
                creator: number | string
            }
        > = await this.operation('findPageInfosByCreatorAndUrls', {
            normalizedUrls: params.normalizedUrls,
            creator: this._idFromReference(params.creatorReference),
        })
        return rawPageInfo?.map(this._preparePageInfoForUser) ?? []
    }

    async deletePageInfo(reference: types.SharedPageInfoReference) {
        await this.operation('deletePageInfoById', {
            id: this._idFromReference(reference),
        })
    }

    async findContentLocatorsByUrlAndUser(params: {
        normalizedUrl: string
        userReference: UserReference
    }): Promise<{
        references: types.SharedContentLocatorReference[]
        locators: types.SharedContentLocator[]
    }> {
        const locators: Array<
            types.SharedContentLocator & { id: number | string }
        > = await this.operation('findLocatorsByUrlAndCreator', {
            normalizedUrl: params.normalizedUrl,
            creator: params.userReference.id,
        })

        return {
            locators: locators,
            references: locators.map((l) => ({
                type: 'shared-content-locator-reference',
                id: l.id,
            })),
        }
    }

    async getContentLocatorsByUrl(
        params: {
            normalizedUrl: string
        } & (
            | {
                  listReference: types.SharedListReference
              }
            | {
                  creatorReference: UserReference
              }
        ),
    ): Promise<{
        references: types.SharedContentLocatorReference[]
        locators: types.SharedContentLocator[]
    }> {
        let locators: Array<
            types.SharedContentLocator & { id: number | string }
        >

        if ('listReference' in params) {
            locators = await this.operation('findLocatorsInListByUrl', {
                normalizedUrl: params.normalizedUrl,
                sharedList: params.listReference.id,
            })
        } else {
            locators = await this.operation('findLocatorsByUrlAndCreator', {
                normalizedUrl: params.normalizedUrl,
                creator: params.creatorReference.id,
            })
        }

        const returnVal: {
            references: types.SharedContentLocatorReference[]
            locators: types.SharedContentLocator[]
        } = {
            locators: [],
            references: [],
        }

        for (const { id, ...locator } of locators) {
            returnVal.references.push({
                id,
                type: 'shared-content-locator-reference',
            })
            returnVal.locators.push(locator)
        }

        return returnVal
    }

    private _preparePageInfoForUser = (
        rawPageInfo:
            | null
            | (types.SharedPageInfo & {
                  id: number | string
                  creator: number | string
                  sourceUrl: string
              }),
    ): {
        reference: types.SharedPageInfoReference
        creatorReference: UserReference
        pageInfo: types.SharedPageInfo & { sourceUrl: string }
    } | null => {
        if (!rawPageInfo) {
            return null
        }
        const reference: types.SharedPageInfoReference = {
            type: 'shared-page-info-reference',
            id: rawPageInfo.id,
        }
        const creatorReference: UserReference = {
            type: 'user-reference',
            id: rawPageInfo.creator,
        }
        delete rawPageInfo.id
        delete rawPageInfo.creator
        return {
            reference,
            creatorReference,
            pageInfo: rawPageInfo,
        }
    }

    async createAnnotations(params: {
        annotationsByPage: {
            [normalizedPageUrl: string]: Array<
                Omit<
                    types.SharedAnnotation,
                    'normalizedPageUrl' | 'updatedWhen' | 'uploadedWhen'
                > & { localId: string; id?: AutoPk }
            >
        }
        listReferences: types.SharedListReference[]
        creator: UserReference
    }): Promise<{
        sharedAnnotationReferences: {
            [localId: string]: types.SharedAnnotationReference
        }
        sharedAnnotationListEntryReferences: {
            [localId: string]: types.SharedAnnotationListEntryReference[]
        }
    }> {
        const batch: OperationBatch = []
        const annotationPlaceholders: { [localId: string]: string } = {}
        const annotationEntryPlaceholders: { [localId: string]: string[] } = {}
        const objectCounts = { annotations: 0, entries: 0 }

        const existingEntryList = await mapByChunk(
            flatten(Object.values(params.annotationsByPage)),
            (annotations) =>
                this.operation('findAnnotationEntriesForAnnotations', {
                    sharedAnnotations: annotations.map((a) => a.id),
                }),
        )
        const existingEntrySet = new Set(
            existingEntryList.map(genListEntryHash),
        )

        for (const [normalizedPageUrl, annotations] of Object.entries(
            params.annotationsByPage,
        )) {
            for (const { localId, ...annotation } of annotations) {
                const annotationPlaceholder = `annotation-${objectCounts.annotations++}`
                annotationPlaceholders[localId] = annotationPlaceholder

                batch.push({
                    placeholder: annotationPlaceholder,
                    operation: 'createObject',
                    collection: 'sharedAnnotation',
                    args: {
                        ...annotation,
                        body: annotation.body ?? null,
                        selector: annotation.selector ?? null,
                        comment: annotation.comment ?? null,
                        color: annotation.color ?? null,
                        normalizedPageUrl,
                        createdWhen: annotation.createdWhen ?? '$now',
                        uploadedWhen: '$now',
                        updatedWhen: '$now',
                        creator: params.creator.id,
                    },
                })

                for (const listReference of params.listReferences) {
                    const toCreate = {
                        sharedList: this._idFromReference(listReference),
                        createdWhen: annotation.createdWhen ?? '$now',
                        uploadedWhen: '$now',
                        updatedWhen: '$now',
                        creator: params.creator.id,
                        normalizedPageUrl,
                    }
                    if (existingEntrySet.has(genListEntryHash(toCreate))) {
                        continue
                    }
                    const listEntryPlaceholder = `entry-${objectCounts.entries++}`
                    annotationEntryPlaceholders[localId] = [
                        ...(annotationEntryPlaceholders[localId] ?? []),
                        listEntryPlaceholder,
                    ]
                    batch.push({
                        placeholder: listEntryPlaceholder,
                        operation: 'createObject',
                        collection: 'sharedAnnotationListEntry',
                        args: toCreate,
                        replace: [
                            {
                                path: 'sharedAnnotation',
                                placeholder: annotationPlaceholder,
                            },
                        ],
                    })
                }
            }
        }

        const batchResult = await this.operation(
            'createAnnotationsAndEntries',
            { batch },
        )

        const result: {
            sharedAnnotationReferences: {
                [localId: string]: types.SharedAnnotationReference
            }
            sharedAnnotationListEntryReferences: {
                [localId: string]: types.SharedAnnotationListEntryReference[]
            }
        } = {
            sharedAnnotationReferences: {},
            sharedAnnotationListEntryReferences: {},
        }

        for (const [localId, annotationPlaceholder] of Object.entries(
            annotationPlaceholders,
        )) {
            result.sharedAnnotationReferences[localId] = {
                type: 'shared-annotation-reference',
                id: batchResult.info[annotationPlaceholder].object.id,
            }
        }

        for (const [localId, listEntryPlaceholders] of Object.entries(
            annotationEntryPlaceholders,
        )) {
            result.sharedAnnotationListEntryReferences[localId] =
                listEntryPlaceholders.map((placeholder) => ({
                    type: 'shared-annotation-list-entry-reference',
                    id: batchResult.info[placeholder].object.id,
                }))
        }

        return result
    }

    async doesAnnotationExistForPageInList(params: {
        listReference: types.SharedListReference
        normalizedPageUrl: string
    }): Promise<boolean> {
        const annotation = await this.operation(
            'findSingleAnnotationEntryByListPage',
            {
                sharedList: this._idFromReference(params.listReference),
                normalizedPageUrl: params.normalizedPageUrl,
            },
        )

        return annotation != null
    }

    async getAnnotationsForPagesInList(params: {
        listReference: types.SharedListReference
        normalizedPageUrls: string[]
    }) {
        if (!params.normalizedPageUrls.length) {
            return {}
        }
        const chunkSize = 10
        if (params.normalizedPageUrls.length > chunkSize) {
            throw new Error(
                `We can't fetch annotations for more than 10 pages at a time`,
            )
        }

        const annotationEntries: Array<
            types.SharedAnnotationListEntry & {
                creator: number | string
                sharedAnnotation: number | string
            }
        > = await this.operation('findAnnotationEntriesByListPages', {
            sharedList: this._idFromReference(params.listReference),
            normalizedPageUrls: params.normalizedPageUrls,
        })

        const result: {
            [normalizedPageUrl: string]: Array<{
                // entry: types.SharedAnnotationListEntry
                annotation: types.SharedAnnotation & {
                    id: AutoPk
                    creator: AutoPk
                }
            }>
        } = {}

        const annotations: Array<
            types.SharedAnnotation & { id: AutoPk; creator: AutoPk }
        > = await mapByChunk(
            annotationEntries,
            (chunk) =>
                this.operation('findAnnotationsByIds', {
                    ids: chunk.map((entry) => entry.sharedAnnotation),
                }),
            chunkSize,
        )

        for (const annotation of annotations) {
            const pageAnnotations = (result[annotation.normalizedPageUrl] =
                result[annotation.normalizedPageUrl] ?? [])
            pageAnnotations.push({ annotation })
        }

        for (const normalizedPageUrl of Object.keys(result)) {
            result[normalizedPageUrl] = orderBy(result[normalizedPageUrl], [
                ({ annotation }) => annotation.createdWhen,
                ANNOTATION_LIST_ENTRY_ORDER,
            ])
        }
        return result
    }

    async getAnnotationListEntriesForListsOnPage(params: {
        listReferences: types.SharedListReference[]
        normalizedPageUrl: string
    }): Promise<{
        [listId: string]: GetAnnotationListEntriesElement[]
    }> {
        const annotationEntries: Array<
            types.SharedAnnotationListEntry & {
                id: number | string
                creator: number | string
                sharedAnnotation: number | string
                sharedList: number | string
            }
        > = await mapByChunk(params.listReferences, (listRefs) =>
            this.operation('findAnnotationEntriesByListsOnPage', {
                sharedLists: listRefs.map((ref) => this._idFromReference(ref)),
                normalizedPageUrl: params.normalizedPageUrl,
            }),
        )

        if ('error' in annotationEntries) {
            throw new Error(annotationEntries['error'] as string)
        }

        const returned: {
            [listId: string]: GetAnnotationListEntriesElement[]
        } = {}
        for (const entry of annotationEntries) {
            const reference: types.SharedAnnotationListEntryReference = {
                type: 'shared-annotation-list-entry-reference',
                id: entry.id,
            }
            const sharedAnnotation: types.SharedAnnotationReference = {
                type: 'shared-annotation-reference',
                id: entry.sharedAnnotation,
            }
            const sharedList: types.SharedListReference = {
                type: 'shared-list-reference',
                id: entry.sharedList,
            }
            delete entry.id

            returned[entry.sharedList] = [
                ...(returned[entry.sharedList] ?? []),
                {
                    ...entry,
                    reference,
                    creator: {
                        type: 'user-reference',
                        id: entry.creator,
                    },
                    sharedList,
                    sharedAnnotation,
                },
            ]
        }
        return returned
    }

    async getAnnotationListEntriesForLists(params: {
        listReferences: types.SharedListReference[]
    }): Promise<{
        [listId: string]: GetAnnotationListEntriesResult
    }> {
        const annotationEntries: Array<
            types.SharedAnnotationListEntry & {
                id: number | string
                creator: number | string
                sharedAnnotation: number | string
                sharedList: number | string
            }
        > = await mapByChunk(params.listReferences, (listRefs) =>
            this.operation('findAnnotationEntriesByLists', {
                sharedLists: listRefs.map((ref) => this._idFromReference(ref)),
            }),
        )

        if ('error' in annotationEntries) {
            throw new Error(annotationEntries['error'] as string)
        }

        const returned: {
            [listId: string]: GetAnnotationListEntriesResult
        } = {}
        for (const entry of annotationEntries) {
            const reference: types.SharedAnnotationListEntryReference = {
                type: 'shared-annotation-list-entry-reference',
                id: entry.id,
            }
            const sharedAnnotation: types.SharedAnnotationReference = {
                type: 'shared-annotation-reference',
                id: entry.sharedAnnotation,
            }
            const sharedList: types.SharedListReference = {
                type: 'shared-list-reference',
                id: entry.sharedList,
            }
            delete entry.id

            returned[entry.sharedList] = {
                ...(returned[entry.sharedList] ?? {}),
                [entry.normalizedPageUrl]: [
                    ...(returned[entry.sharedList]?.[entry.normalizedPageUrl] ??
                        []),
                    {
                        ...entry,
                        reference,
                        creator: {
                            type: 'user-reference',
                            id: entry.creator,
                        },
                        sharedList,
                        sharedAnnotation,
                    },
                ],
            }
        }
        return returned
    }

    async getAnnotationListEntries(params: {
        listReference: types.SharedListReference
        ignoreFromUser?: UserReference
        from?: number
    }) {
        const op =
            params.from != null
                ? 'findAnnotationEntriesByListAfterTime'
                : 'findAnnotationEntriesByList'
        let annotationEntries: Array<
            types.SharedAnnotationListEntry & {
                id: number | string
                creator: number | string
                sharedAnnotation: number | string
                sharedList: number | string
            }
        > = await this.operation(op, {
            sharedList: this._idFromReference(params.listReference),
            from: params.from,
        })

        // TODO: Maybe move this to the DB query (putting here for now as too many indicies)
        if (params.ignoreFromUser) {
            annotationEntries = annotationEntries.filter(
                (entry) => entry.creator !== params.ignoreFromUser.id,
            )
        }

        const returned: GetAnnotationListEntriesResult = {}
        for (const entry of annotationEntries) {
            const reference: types.SharedAnnotationListEntryReference = {
                type: 'shared-annotation-list-entry-reference',
                id: entry.id,
            }
            const sharedAnnotation: types.SharedAnnotationReference = {
                type: 'shared-annotation-reference',
                id: entry.sharedAnnotation,
            }
            const sharedList: types.SharedListReference = {
                type: 'shared-list-reference',
                id: entry.sharedList,
            }
            delete entry.id

            const pageEntries = (returned[entry.normalizedPageUrl] =
                returned[entry.normalizedPageUrl] ?? [])
            pageEntries.push({
                ...entry,
                reference,
                creator: { type: 'user-reference', id: entry.creator },
                sharedList,
                sharedAnnotation,
            })
        }
        return returned
    }

    async getAnnotationListEntriesForAnnotation(params: {
        annotationReference: types.SharedAnnotationReference
    }) {
        const annotationEntries: any[] = await this.operation(
            'findAnnotationEntriesForAnnotation',
            {
                sharedAnnotation: params.annotationReference.id,
            },
        )

        const relations = {
            creator: 'user-reference' as UserReference['type'],
            sharedAnnotation:
                'shared-annotation-reference' as types.SharedAnnotationReference['type'],
            sharedList:
                'shared-list-reference' as types.SharedListReference['type'],
        }
        return annotationEntries.map((entry) =>
            augmentObjectWithReferences<
                types.SharedAnnotationListEntry,
                types.SharedAnnotationListEntryReference,
                typeof relations
            >(entry, 'shared-annotation-list-entry-reference', relations),
        )
    }

    async enrichAnnotationsWithColorsFromUsers(
        userIds: AutoPk[],
        annotations: Array<
            types.SharedAnnotation & {
                id: number | string
                creator: number | string
            }
        >,
    ) {
        type ColorSetting = { id: string; color: string; label: string }

        const allUserColors: { [userId: AutoPk]: ColorSetting[] } = {}
        for (const user of userIds) {
            const settingsRecord: PersonalMemexSetting<ColorSetting[]> | null =
                await this.options.storageManager
                    .collection('personalMemexSetting')
                    .findOneObject({
                        name: SYNCED_SETTING_KEYS.highlightColorSettings,
                        user: user,
                    })

            if (settingsRecord) {
                allUserColors[user] = settingsRecord.value
            }
        }

        for (const annotation of annotations) {
            if (annotation.color) {
                const colorToReplace = allUserColors[annotation.creator]?.find(
                    (item) => annotation.color === item.id,
                )

                if (colorToReplace) {
                    annotation.color = JSON.stringify([
                        colorToReplace.color,
                        colorToReplace.label,
                    ])
                }
            }
        }

        return annotations
    }

    async getAnnotations(params: {
        references: types.SharedAnnotationReference[]
        skipUserHighlightColors?: boolean
    }) {
        let annotations: Array<
            types.SharedAnnotation & {
                id: number | string
                creator: number | string
            }
        > = await mapByChunk(params.references, (refChunk) =>
            this.operation('findAnnotationsByIds', {
                ids: refChunk.map((ref) => ref.id),
            }),
        )

        const userIds: AutoPk[] = []
        for (const annotation of annotations) {
            if (!userIds.includes(annotation.creator)) {
                userIds.push(annotation.creator)
            }
        }

        if (!params.skipUserHighlightColors) {
            annotations = await this.enrichAnnotationsWithColorsFromUsers(
                userIds,
                annotations,
            )
        }

        const returned: GetAnnotationsResult = {}
        for (const annotation of annotations) {
            const id = annotation.id
            returned[id] = this._prepareAnnotationForUser(annotation)
        }

        return returned
    }

    async getListAnnotationsByCreatorAndPageUrl(params: {
        creatorReference: UserReference
        normalizedPageUrl: string
        sharedListReference: types.SharedListReference
    }): Promise<SharedAnnotation[]> {
        const annotationEntries: Array<
            types.SharedAnnotationListEntry & {
                sharedAnnotation: AutoPk
            }
        > = await this.operation('findAnnotationEntriesByCreatorAndPageUrl', {
            creator: this._idFromReference(params.creatorReference),
            normalizedPageUrl: params.normalizedPageUrl,
            sharedList: params.sharedListReference.id,
        })

        const annotations: Array<
            types.SharedAnnotation & {
                id: AutoPk
                creator: AutoPk
            }
        > = await this.operation('findAnnotationsByIds', {
            ids: annotationEntries.map((entry) => entry.sharedAnnotation),
        })

        const returned = annotations.map((annotation) =>
            this._prepareAnnotationForUser(annotation),
        )
        return returned
    }

    async getAnnotationsByCreatorAndPageUrl(params: {
        creatorReference: UserReference
        normalizedPageUrl: string
    }): Promise<SharedAnnotation[]> {
        const annotations: Array<
            types.SharedAnnotation & {
                id: AutoPk
                creator: AutoPk
            }
        > = await this.operation('findAnnotationsByCreatorAndPageUrl', {
            creator: this._idFromReference(params.creatorReference),
            normalizedPageUrl: params.normalizedPageUrl,
        })

        const returned = annotations.map((annotation) =>
            this._prepareAnnotationForUser(annotation),
        )
        return returned
    }

    _prepareAnnotationForUser(
        rawAnnotation: types.SharedAnnotation & {
            id: AutoPk
            creator: AutoPk
        },
    ): SharedAnnotation {
        const reference: types.SharedAnnotationReference = {
            type: 'shared-annotation-reference',
            id: rawAnnotation.id,
        }

        delete rawAnnotation.id
        const creatorReference: UserReference = {
            type: 'user-reference',
            id: rawAnnotation.creator,
        }
        return {
            ...rawAnnotation,
            creator: creatorReference,
            reference,
            linkId: this.getSharedAnnotationLinkID(reference),
        }
    }

    async getAnnotation(params: {
        reference: types.SharedAnnotationReference
    }): Promise<{
        annotation: types.SharedAnnotation
        creatorReference: UserReference
    } | null> {
        const id = this._idFromReference(params.reference)
        const retrievedAnnotation:
            | null
            | (types.SharedAnnotation & {
                  id: string | number
                  creator: string | number
              }) = await this.operation('findAnnotationById', { id })
        if (!retrievedAnnotation) {
            return null
        }
        const creatorReference: UserReference = {
            type: 'user-reference',
            id: retrievedAnnotation.creator,
        }
        delete retrievedAnnotation.id
        delete retrievedAnnotation.creator
        return {
            annotation: retrievedAnnotation as types.SharedAnnotation,
            creatorReference,
        }
    }

    async addAnnotationsToLists(params: {
        creator: UserReference
        sharedListReferences: types.SharedListReference[]
        sharedAnnotations: Array<{
            reference: types.SharedAnnotationReference
            normalizedPageUrl: string
            createdWhen: number
        }>
        skipCheckExisting?: boolean
    }) {
        const existingEntryList = !params.skipCheckExisting
            ? await mapByChunk(params.sharedAnnotations, (annotations) =>
                  this.operation('findAnnotationEntriesForAnnotations', {
                      sharedAnnotations: annotations.map((a) => a.reference.id),
                  }),
              )
            : []

        const existingEntrySet = new Set(
            existingEntryList.map(genListEntryHash),
        )

        const batch: OperationBatch = []
        const objectCounts = { entries: 0 }
        for (const {
            reference: annotationReference,
            normalizedPageUrl,
            createdWhen,
        } of params.sharedAnnotations) {
            for (const listReference of params.sharedListReferences) {
                const toCreate = {
                    sharedList: this._idFromReference(listReference),
                    sharedAnnotation:
                        this._idFromReference(annotationReference),
                    createdWhen,
                    uploadedWhen: '$now',
                    updatedWhen: '$now',
                    creator: params.creator.id,
                    normalizedPageUrl,
                }
                if (
                    !params.skipCheckExisting &&
                    existingEntrySet.has(genListEntryHash(toCreate))
                ) {
                    continue
                }

                batch.push({
                    placeholder: `entry-${objectCounts.entries++}`,
                    operation: 'createObject',
                    collection: 'sharedAnnotationListEntry',
                    args: toCreate,
                })
            }
        }

        await this.operation('createAnnotationListEntries', { batch })
    }

    async removeAnnotationsFromLists(params: {
        sharedListReferences?: types.SharedListReference[]
        sharedAnnotationReferences: Array<types.SharedAnnotationReference>
    }) {
        const batch: OperationBatch = []
        let placeholderCount = 0

        const listIds =
            params.sharedListReferences &&
            new Set(
                params.sharedListReferences.map((reference) =>
                    this._idFromReference(reference),
                ),
            )

        await forEachChunkAsync(
            params.sharedAnnotationReferences,
            async (sharedAnnotationChunk) => {
                const annotationEntries: Array<{
                    id: string | number
                    sharedList: string | number
                }> = await this.operation(
                    'findAnnotationEntriesForAnnotations',
                    {
                        sharedAnnotations: sharedAnnotationChunk.map(
                            (sharedAnnotationReference) =>
                                this._idFromReference(
                                    sharedAnnotationReference,
                                ),
                        ),
                    },
                )

                const filtered = listIds
                    ? annotationEntries.filter(
                          (annotationEntry) =>
                              !listIds ||
                              listIds.has(annotationEntry.sharedList),
                      )
                    : annotationEntries
                batch.push(
                    ...filtered.map((annotationEntry) => ({
                        placeholder: `deletion-${placeholderCount++}`,
                        operation: 'deleteObjects' as 'deleteObjects',
                        collection: 'sharedAnnotationListEntry',
                        where: {
                            id: annotationEntry.id,
                        },
                    })),
                )
            },
        )

        await forEachChunkAsync(
            batch,
            (batchChunk) =>
                this.operation('deleteAnnotationEntries', {
                    batch: batchChunk,
                }),
            400,
        )
    }

    async removeAnnotationListEntries(params: {
        annotationEntryReferences: types.SharedAnnotationListEntryReference[]
    }) {
        const batch: OperationBatch = params.annotationEntryReferences.map(
            (annotationEntry, index) => ({
                placeholder: `deletion-${index}`,
                operation: 'deleteObjects' as 'deleteObjects',
                collection: 'sharedAnnotationListEntry',
                where: {
                    id: annotationEntry.id,
                },
            }),
        )
        await forEachChunkAsync(
            batch,
            (batchChunk) =>
                this.operation('deleteAnnotationEntries', {
                    batch: batchChunk,
                }),
            400,
        )
    }

    async removeAnnotations(params: {
        sharedAnnotationReferences: Array<types.SharedAnnotationReference>
    }) {
        await this.removeAnnotationsFromLists(params)

        let placeholderCount = 0
        const batch: OperationBatch = params.sharedAnnotationReferences.map(
            (reference) => ({
                placeholder: `deletion-${placeholderCount++}`,
                operation: 'deleteObjects' as 'deleteObjects',
                collection: 'sharedAnnotation',
                where: {
                    id: this._idFromReference(reference),
                },
            }),
        )

        await forEachChunkAsync(
            batch,
            (batchChunk) =>
                this.operation('deleteAnnotations', { batch: batchChunk }),
            400,
        )
    }

    async updateAnnotationComment(params: {
        sharedAnnotationReference: types.SharedAnnotationReference
        updatedComment: string
        now?: number
    }) {
        await this.operation('updateAnnotationComment', {
            id: this._idFromReference(params.sharedAnnotationReference),
            comment: params.updatedComment,
            updatedWhen: params.now ?? Date.now(),
        })
    }

    async updateAnnotationHighlight(params: {
        sharedAnnotationReference: types.SharedAnnotationReference
        updatedHighlight: string
        now?: number
    }) {
        await this.operation('updateAnnotationHighlight', {
            id: this._idFromReference(params.sharedAnnotationReference),
            body: params.updatedHighlight,
            updatedWhen: params.now ?? Date.now(),
        })
    }

    async updateAnnotationColor(params: {
        sharedAnnotationReference: types.SharedAnnotationReference
        updatedColor: string
        now?: number
    }) {
        await this.operation('updateAnnotationColor', {
            id: this._idFromReference(params.sharedAnnotationReference),
            color: params.updatedColor,
            updatedWhen: params.now ?? Date.now(),
        })
    }

    async createListKey(params: {
        key: Omit<types.SharedListKey, 'createdWhen' | 'updatedWhen'>
        listReference: types.SharedListReference
        listKeyReference?: types.SharedListKeyReference
        now?: number
    }): Promise<{
        keyString: string
    }> {
        const now = params.now ?? Date.now()
        const key = (
            await this.options.storageManager.operation(
                'createObject',
                'sharedListKey',
                {
                    ...params.key,
                    ...(params.listKeyReference
                        ? { id: maybeInt(params.listKeyReference.id) }
                        : {}),
                    createdWhen: now,
                    updatedWhen: now,
                    sharedList: params.listReference.id,
                    disabled: false,
                },
            )
        ).object
        return { keyString: key.id }
    }

    async getListKeys(params: { listReference: types.SharedListReference }) {
        const retrievedKeys: any[] = await this.operation('findKeysByList', {
            sharedList: params.listReference.id,
        })
        const relations = {
            sharedList:
                'shared-list-reference' as types.SharedListReference['type'],
        }
        return retrievedKeys.map((key) =>
            augmentObjectWithReferences<
                types.SharedListKey,
                types.SharedListKeyReference,
                typeof relations
            >(key, 'shared-list-key-reference', relations),
        )
    }

    async getListKey(params: {
        listReference: types.SharedListReference
        keyString: string
    }) {
        const id =
            this.options.autoPkType === 'string'
                ? params.keyString
                : parseInt(params.keyString)
        if (typeof id === 'number' && isNaN(id)) {
            return null
        }
        const retrievedKey = await this.operation('findListKey', {
            sharedList: maybeInt(params.listReference.id),
            id,
        })
        const relations = {
            sharedList:
                'shared-list-reference' as types.SharedListReference['type'],
        }

        return augmentObjectWithReferences<
            types.SharedListKey,
            types.SharedListKeyReference,
            typeof relations
        >(retrievedKey, 'shared-list-key-reference', relations)
    }

    async deleteListKey(params: {
        listReference: types.SharedListReference
        keyString: string
    }) {
        await this.operation('deleteListKey', {
            sharedList: params.listReference.id,
            id:
                this.options.autoPkType === 'number'
                    ? parseInt(params.keyString)
                    : params.keyString,
        })
    }

    private mapRawListRolesToReferences(
        retrievedRoles: Array<
            types.SharedListRole & { user: AutoPk; sharedList: AutoPk }
        >,
    ) {
        const relations = {
            user: 'user-reference' as UserReference['type'],
            sharedList:
                'shared-list-reference' as types.SharedListReference['type'],
        }
        return retrievedRoles.map((retrievedRole) =>
            augmentObjectWithReferences<
                types.SharedListRole,
                types.SharedListRoleReference,
                typeof relations
            >(retrievedRole, 'shared-list-role-reference', relations),
        )
    }

    async getUserListRoles(params: { userReference: UserReference }) {
        const retrievedRoles: Array<any> = await this.operation(
            'findListRolesByUser',
            { user: params.userReference.id },
        )
        return this.mapRawListRolesToReferences(retrievedRoles)
    }

    async getUserListRolesForLists(params: {
        listReferences: types.SharedListReference[]
        userReference: UserReference
    }) {
        const retrievedRoles: Array<any> = await this.operation(
            'findListRolesByUserForLists',
            {
                user: params.userReference.id,
                sharedLists: params.listReferences.map((ref) => ref.id),
            },
        )
        return this.mapRawListRolesToReferences(retrievedRoles)
    }

    async getListTree(params: {
        listReference: types.SharedListReference
    }): Promise<SharedListTree | null> {
        const listTree = await this.operation('findSharedListTree', {
            sharedList: params.listReference.id,
        })
        return listTree
    }

    async getListTrees(params: {
        listReferences: types.SharedListReference[]
    }): Promise<SharedListTree[]> {
        const listTrees: SharedListTree[] = await this.operation(
            'findSharedListTrees',
            { sharedLists: params.listReferences.map((ref) => ref.id) },
        )
        return listTrees
    }

    async getListTreeChildren(params: {
        listReference: types.SharedListReference
    }): Promise<SharedListTree[]> {
        const listTrees: SharedListTree[] = await this.operation(
            'findSharedListTreesByParent',
            { parentListId: params.listReference.id },
        )
        return listTrees
    }

    async getListRole(params: {
        listReference: types.SharedListReference
        userReference: UserReference
    }) {
        const retrievedRole = await this.operation('findListRole', {
            sharedList: params.listReference.id,
            user: params.userReference.id,
        })
        const relations = {
            user: 'user-reference' as UserReference['type'],
            sharedList:
                'shared-list-reference' as types.SharedListReference['type'],
        }
        return augmentObjectWithReferences<
            types.SharedListRole,
            types.SharedListRoleReference,
            typeof relations
        >(retrievedRole, 'shared-list-role-reference', relations)
    }

    async getListRolesLineage(
        params: GetListTreeRoleParams,
    ): Promise<{ [listId: string]: GetListTreeRolesResult }> {
        const baseListTree = await this.getListTree({
            listReference: params.baseListReference,
        })
        // If tree isn't found then we're dealing with older list data and can only attempt to get the roles for the given list
        if (!baseListTree) {
            const roles = await this.getListRoles(params)
            return { [params.baseListReference.id]: roles }
        }

        const listIdsLineage = [
            ...extractMaterializedPathIds(baseListTree.path, 'string'),
            baseListTree.sharedList,
        ]

        const retrievedRoles: { [listId: string]: GetListTreeRolesResult } = {}
        for (const sharedList of listIdsLineage) {
            const roles = await this.operation('findListRoles', { sharedList })
            retrievedRoles[sharedList] = this.mapRawListRolesToReferences(roles)
        }
        return retrievedRoles
    }

    async getListRoles(
        params: GetListTreeRoleParams,
    ): Promise<GetListTreeRolesResult> {
        const retrievedRoles = await this.operation('findListRoles', {
            sharedList: params.baseListReference.id,
        })
        return this.mapRawListRolesToReferences(retrievedRoles)
    }

    async getListRolesLineageForUsers(
        params: GetListTreeRoleParams & {
            userReference: UserReference
            sharedListTree?: SharedListTree
        },
    ): Promise<GetListTreeRolesResult> {
        const baseListTree =
            params.sharedListTree ??
            (await this.getListTree({
                listReference: params.baseListReference,
            }))

        // If tree isn't found then we're dealing with older list data and can only attempt to get the roles for the given list
        if (baseListTree == null) {
            return this.getListRoles(params)
        }

        const listIdsLineage = [
            ...extractMaterializedPathIds(baseListTree.path, 'string'),
            baseListTree.sharedList,
        ].reverse() // Reverse this so we're going from the base list to the root

        const roles: Array<
            types.SharedListRole & { sharedList: AutoPk; user: AutoPk }
        > = await this.operation('findListRolesByUserForLists', {
            user: params.userReference.id,
            sharedLists: listIdsLineage,
        })
        // TODO: Sort roles by listIdsLineage
        return this.mapRawListRolesToReferences(roles)
    }

    async createListRole(params: {
        listReference: types.SharedListReference
        userReference: UserReference
        roleID: types.SharedListRoleID
        now?: number
    }) {
        await this.operation('createListRole', {
            createdWhen: params.now ?? Date.now(),
            updatedWhen: params.now ?? Date.now(),
            sharedList: maybeInt(params.listReference.id),
            user: params.userReference.id,
            roleID: params.roleID,
        })
    }

    async updateListRole(params: {
        listReference: types.SharedListReference
        userReference: UserReference
        roleID: types.SharedListRoleID
    }) {
        await this.operation('updateListRole', {
            sharedList: maybeInt(params.listReference.id),
            user: params.userReference.id,
            roleID: params.roleID,
        })
    }

    async createUploadLocator(locator: {
        uploadId: string
        originalUrl: string
        normalizedUrl: string
        userReference: UserReference
        listReference?: types.SharedListReference
    }) {
        await this.operation('createUploadLocator', {
            locationScheme: LocationSchemeType.UploadStorage,
            location: locator.uploadId,
            creator: locator.userReference.id,
            normalizedUrl: locator.normalizedUrl,
            originalUrl: locator.originalUrl,
            sharedList: locator.listReference?.id ?? null,
        })
    }

    async createLocatorsAndFingerprintsForList(params: {
        creator: UserReference
        listReferences: types.SharedListReference[]
        normalizedPageUrl: string
        fingerprints: Array<
            Omit<types.SharedContentFingerprint, 'normalizedUrl'>
        >
        locators: Array<Omit<types.SharedContentLocator, 'normalizedUrl'>>
    }) {
        const existingFingerprints: Array<
            types.SharedContentFingerprint & { sharedList: AutoPk }
        > = await fetchInChunks(params.listReferences, (lists) =>
            this.operation('findFingerprintsInListsByUrl', {
                normalizedUrl: params.normalizedPageUrl,
                sharedLists: lists.map((listReference) => listReference.id),
            }),
        )
        const existingLocators: Array<
            types.SharedContentLocator & { sharedList: AutoPk }
        > = await fetchInChunks(params.listReferences, (lists) =>
            this.operation('findLocatorsInListsByUrl', {
                normalizedUrl: params.normalizedPageUrl,
                sharedLists: lists.map((listReference) => listReference.id),
            }),
        )

        const batch: OperationBatch = []
        for (const [
            listIndex,
            listReference,
        ] of params.listReferences.entries()) {
            for (const [
                fingerprintIndex,
                fingerprint,
            ] of params.fingerprints.entries()) {
                if (
                    existingFingerprints.find(
                        (existing) =>
                            existing.sharedList === listReference.id &&
                            fingerprintsEqual(existing, fingerprint),
                    )
                ) {
                    continue
                }

                batch.push({
                    placeholder: `fingerprint-${fingerprintIndex}-${listIndex}`,
                    operation: 'createObject',
                    collection: 'sharedContentFingerprint',
                    args: {
                        ...fingerprint,
                        creator: params.creator.id,
                        normalizedUrl: params.normalizedPageUrl,
                        sharedList: listReference.id,
                    },
                })
            }
            for (const [locatorIndex, locator] of params.locators.entries()) {
                if (
                    existingLocators.find(
                        (existing) =>
                            existing.sharedList === listReference.id &&
                            existing.originalUrl === locator.originalUrl,
                    )
                ) {
                    continue
                }

                batch.push({
                    placeholder: `locator-${locatorIndex}-${listIndex}`,
                    operation: 'createObject',
                    collection: 'sharedContentLocator',
                    args: {
                        ...locator,
                        location: locator.location ?? null,
                        creator: params.creator.id,
                        normalizedUrl: params.normalizedPageUrl,
                        sharedList: listReference.id,
                    },
                })
            }
        }

        await forEachChunkAsync(batch, (batchChunk) =>
            this.operation('createFingerprintsAndLocators', {
                batch: batchChunk,
            }),
        )
    }

    async createUnlistedLocatorsAndFingerprints(params: {
        creator: UserReference
        normalizedPageUrl: string
        fingerprints: Array<
            Omit<types.SharedContentFingerprint, 'normalizedUrl'>
        >
        locators: Array<Omit<types.SharedContentLocator, 'normalizedUrl'>>
    }) {
        const existingFingerprints: Array<
            types.SharedContentFingerprint & { sharedList: AutoPk }
        > = await this.operation('findFingerprintsByUrl', {
            normalizedUrl: params.normalizedPageUrl,
        })

        const batch: OperationBatch = []
        for (const [
            fingerprintIndex,
            fingerprint,
        ] of params.fingerprints.entries()) {
            if (
                existingFingerprints.find((existing) =>
                    fingerprintsEqual(existing, fingerprint),
                )
            ) {
                continue
            }

            batch.push({
                placeholder: `fingerprint-${fingerprintIndex}`,
                operation: 'createObject',
                collection: 'sharedContentFingerprint',
                args: {
                    ...fingerprint,
                    creator: params.creator.id,
                    normalizedUrl: params.normalizedPageUrl,
                    sharedList: null,
                },
            })
        }
        for (const [locatorIndex, locator] of params.locators.entries()) {
            batch.push({
                placeholder: `locator-${locatorIndex}`,
                operation: 'createObject',
                collection: 'sharedContentLocator',
                args: {
                    ...locator,
                    location: locator.location ?? null,
                    creator: params.creator.id,
                    normalizedUrl: params.normalizedPageUrl,
                    sharedList: null,
                },
            })
        }

        await forEachChunkAsync(batch, (batchChunk) =>
            this.operation('createFingerprintsAndLocators', {
                batch: batchChunk,
            }),
        )
    }

    async getNormalizedUrlsByFingerprints(params: {
        listReferences: types.SharedListReference[]
        fingerprints: ContentFingerprint[]
    }) {
        if (params.fingerprints.length > 10) {
            throw new Error(
                `Cannot normalized URLs for more than 10 fingerprints at a time`,
            )
        }

        const retrievedFingerprints = flatten(
            await Promise.all(
                params.fingerprints.map((fingerprint) =>
                    fetchInChunks(
                        params.listReferences,
                        (
                            listReferences,
                        ): Promise<
                            Array<
                                types.SharedContentFingerprint & {
                                    sharedList: AutoPk
                                }
                            >
                        > =>
                            this.operation('findFingerprintInLists', {
                                fingerprint: fingerprint.fingerprint,
                                sharedLists: listReferences.map(
                                    (ref) => ref.id,
                                ),
                            }),
                    ),
                ),
            ),
        )

        const normalizedUrls: {
            [listid: string]: {
                listReference: types.SharedListReference
                normalizedUrl: string
                fingerprint: ContentFingerprint
            }
        } = {}
        for (const retrievedFingerprint of retrievedFingerprints) {
            const matchedFingerprint = params.fingerprints.find((fingerprint) =>
                fingerprintsEqual(fingerprint, retrievedFingerprint),
            )
            if (matchedFingerprint) {
                normalizedUrls[retrievedFingerprint.sharedList] = {
                    fingerprint: matchedFingerprint,
                    normalizedUrl: retrievedFingerprint.normalizedUrl,
                    listReference: {
                        type: 'shared-list-reference',
                        id: retrievedFingerprint.sharedList,
                    },
                }
            }
        }

        return normalizedUrls
    }

    _idFromReference(reference: { id: number | string }): number | string {
        return idFromAutoPkReference(reference, this.options)
    }

    _referenceFromLinkId<Type extends string>(type: Type, id: string) {
        return autoPkReferenceFromLinkId(type, id, this.options)
    }
}

const genListEntryHash = (entry: {
    sharedList: number | string
    normalizedPageUrl: string
}) => `${entry.sharedList}-${entry.normalizedPageUrl}`
