import type fetch from 'node-fetch'
import type { BaseAuth, UserRecord } from 'firebase-admin/auth'
import type StorageManager from '@worldbrain/storex/ts'
import type { OperationBatch } from '@worldbrain/storex/ts'

import type {
    AnnotationsWithThreadsData,
    CollectionDetailsResult,
    ContentSharingBackendInterface,
    LoadEntriesForListsResult,
    LoadPageAnnotationRefsForListsResult,
} from './types'
import type {
    ExceptionCapturer,
    FunctionsBackendServices,
    FunctionsBackendStorageModules,
    FunctionsConfig,
} from '../../firebase-backend/types'
import { processListKey } from '../keys'
import type { AutoPk, IdField } from '../../storage/types'
import type { URLNormalizer } from '../../url-utils/normalize/types'
import { createPageLinkListTitle } from '../utils'
import {
    SharedAnnotationReference,
    SharedList,
    SharedListEntry,
    SharedListEntryReference,
    SharedListKey,
    SharedListKeyReference,
    SharedListReference,
    SharedListRoleID,
    SharedListTree,
    SharedPageInfo,
} from '../types'
import { createPersonalCloudStorageUtils } from '../storage/utils'
import {
    ContentLocatorFormat,
    ContentLocatorType,
    FingerprintSchemeType,
    LocationSchemeType,
} from '../../personal-cloud/storage/types'
import {
    fetchTitleFromOpenGraphData,
    fetchTitleFromTwitterAPI,
} from '../../opengraph/utils'
import {
    buildBaseLocatorUrl,
    doesUrlPointToPdf,
    isMemexPageAPdf,
} from '../../page-indexing/utils'
import type { ExtractedPDFData } from '../../page-indexing/types'
import { CLOUDFLARE_WORKER_URLS } from '../storage/constants'
import { PDF_PROXY_ROUTE } from '../../cloudflare-worker/constants'
import {
    COLLECTION_DETAILS_PAGE_SIZE,
    LIST_EMAIL_INVITE_VALIDITY_MS,
} from '../constants'
import chunk from 'lodash/chunk'
import flatten from 'lodash/flatten'
import partition from 'lodash/partition'
import { mapValues } from '../../utils/iteration'
import type { GetAnnotationsResult } from '../storage/types'
import type { UserReference } from '../../web-interface/types/users'
import {
    augmentObjectWithReferences,
    ObjectWithReferences,
} from '../../storage/references'
import type {
    PersonalList,
    PersonalListTree,
} from '../../web-interface/types/storex-generated/personal-cloud'
import { signToken } from '../../utils/secure-tokens'
import type { PdfDownloadTokenData } from '../../pdf/uploads/types'
import { RETRIEVE_PDF_ROUTE } from '../../pdf/uploads/constants'
import { ROOT_NODE_PARENT_ID } from '../tree-utils'
import { DEFAULT_KEY } from '../../utils/item-ordering'
import { OG_FULLRENDER_DOMAINS } from '../../opengraph/constants'
import { BSKY_LIST_OWNER_USER } from '../../bsky/storage/constants'

export class ContentSharingBackend implements ContentSharingBackendInterface {
    private secret: Uint8Array

    constructor(
        private dependencies: {
            fbAuth: () => Pick<BaseAuth, 'getUser' | 'getUsers'>
            sendPrivateListEmailInvite: (
                emailAddress: string,
                details: Pick<SharedListKey, 'expiresWhen' | 'roleID'> & {
                    spaceName: string
                    spaceURLwithKey: string
                },
            ) => Promise<{ status: 'success' | 'failure' }>
            storageManager: StorageManager
            storageModules: Pick<
                FunctionsBackendStorageModules,
                | 'activityFollows'
                | 'contentSharing'
                | 'contentConversations'
                | 'users'
            >
            services: Partial<Pick<FunctionsBackendServices, 'pushMessaging'>>
            getConfig: () => Pick<
                FunctionsConfig,
                'content_sharing' | 'deployment'
            >
            getSqlStorageMananager?: () => Promise<StorageManager>
            getCurrentUserId: () => Promise<AutoPk | null>
            captureException: ExceptionCapturer
            normalizeUrl: URLNormalizer
            fetchPDFData: (
                fullUrl: string,
                proxyUrl?: string,
            ) => Promise<Pick<ExtractedPDFData, 'title' | 'pdfMetadata'>>
            fetch: typeof fetch
            secretPlainText: string
        },
    ) {
        this.secret = new TextEncoder().encode(dependencies.secretPlainText)
    }

    private async getCurrentUserId(aim?: string): Promise<AutoPk> {
        const userId = await this.dependencies.getCurrentUserId()
        if (!userId) {
            throw new Error(
                aim
                    ? `Tried to ${aim} without being authenticated`
                    : 'No user authenticated',
            )
        }
        return userId
    }

    loadCollectionDetails: ContentSharingBackendInterface['loadCollectionDetails'] =
        async (params) => {
            const { contentSharing } = this.dependencies.storageModules

            const listReference = {
                type: 'shared-list-reference' as const,
                id: params.listId,
            }
            const sharedList = await contentSharing.getSharedList(listReference)
            if (!sharedList) {
                return { status: 'not-found' }
            }
            const rawSharedListTree = await contentSharing.getListTree({
                listReference,
            })

            if (
                !(await this._checkListReadAccess(
                    sharedList,
                    rawSharedListTree,
                ))
            ) {
                return {
                    status: 'permission-denied',
                    data: {
                        listTitle: sharedList.title,
                        creator: sharedList.creator.id,
                    },
                }
            }

            let listEntryReference: SharedListEntryReference
            if ('entryId' in params && params.entryId != null) {
                listEntryReference = {
                    id: params.entryId,
                    type: 'shared-list-entry-reference',
                }
            } else if (
                'normalizedPageUrl' in params &&
                params.normalizedPageUrl != null
            ) {
                const listEntry = await contentSharing.getListEntryByListAndUrl(
                    {
                        listReference,
                        normalizedPageUrl: params.normalizedPageUrl,
                    },
                )
                listEntryReference = {
                    id: listEntry.reference.id,
                    type: 'shared-list-entry-reference',
                }
            }
            const pageEntries = await contentSharing.getSharedListEntries(
                sharedList,
                {
                    fetchSingleEntry: listEntryReference,
                    maxEntryCount: COLLECTION_DETAILS_PAGE_SIZE,
                    getUploadedPdfUrl:
                        listEntryReference != null
                            ? async (uploadId) => {
                                  const tokenData: PdfDownloadTokenData = {
                                      type: 'download',
                                      uploadId,
                                  }
                                  const token = await signToken({
                                      data: tokenData,
                                      expiration: '5m',
                                      secret: this.secret,
                                  })
                                  const cfWorkerUrl =
                                      await this.getCloudflareWorkerUrl()
                                  return `${cfWorkerUrl}${RETRIEVE_PDF_ROUTE}?token=${token}`
                              }
                            : undefined,
                },
            )

            let collaborationKey: string
            const userId = await this.dependencies.getCurrentUserId()
            if (userId === sharedList.creator.id) {
                const listKeys = await contentSharing.getListKeys({
                    listReference,
                })
                collaborationKey = listKeys
                    .find((key) => key.roleID >= SharedListRoleID.ReadWrite)
                    ?.reference.id.toString()
            }

            const rolesByList = await contentSharing.getListRolesLineage({
                baseListReference: listReference,
            })

            let usersToLoad = new Set(
                pageEntries.map((entry) => entry.creator.id),
            )
            const data: Extract<
                CollectionDetailsResult,
                { status: 'success' }
            >['data'] = {
                retrievedList: {
                    sharedList,
                    entries: pageEntries,
                    creator: sharedList.creator,
                    sharedListTree: augmentObjectWithReferences(
                        rawSharedListTree,
                        'shared-list-tree-reference',
                        {
                            sharedList: 'shared-list-reference',
                            parentListId: 'shared-list-reference',
                        },
                    ),
                },
                annotationEntries: {},
                usersToLoad: [],
                collaborationKey,
                rolesByList,
            }

            if ('entryId' in params || 'normalizedPageUrl' in params) {
                const normalizedPageUrl = pageEntries[0].normalizedUrl
                const annotationEntriesByList =
                    await contentSharing.getAnnotationListEntriesForListsOnPage(
                        {
                            listReferences: [listReference],
                            normalizedPageUrl,
                        },
                    )
                const annotationEntries =
                    annotationEntriesByList[listReference.id] ?? []
                data.annotationEntries = {
                    [normalizedPageUrl]: annotationEntries,
                }
                const annotationsResult = await this._loadPageAnnotations(
                    listReference,
                    {
                        [normalizedPageUrl]: annotationEntries.map(
                            (entry) => entry.sharedAnnotation,
                        ),
                    },
                    [normalizedPageUrl],
                )
                usersToLoad = new Set([
                    ...usersToLoad,
                    ...annotationsResult.usersToLoad,
                ])
                data.annotations = annotationsResult.annotations
                data.threads = annotationsResult.threads
            } else {
                data.annotationEntries =
                    await contentSharing.getAnnotationListEntries({
                        listReference,
                    })
            }
            data.usersToLoad = [...usersToLoad]

            return { status: 'success', data }
        }

    loadCollectionDetailsPage: ContentSharingBackendInterface['loadCollectionDetailsPage'] =
        async (params) => {
            const { contentSharing } = this.dependencies.storageModules

            const listReference = {
                type: 'shared-list-reference' as const,
                id: params.listId,
            }
            const sharedList = await contentSharing.getSharedList(listReference)
            if (!sharedList) {
                return { status: 'not-found' }
            }
            if (!(await this._checkListReadAccess(sharedList))) {
                return { status: 'permission-denied' }
            }

            return {
                status: 'success',
                data: {
                    entries: await contentSharing.getListEntriesByList({
                        listReference,
                        from: params.from,
                        limit: COLLECTION_DETAILS_PAGE_SIZE,
                    }),
                },
            }
        }

    private async _checkListReadAccess(
        sharedList: ObjectWithReferences<
            Pick<SharedList, 'private'>,
            SharedListReference,
            { creator: string }
        >,
        sharedListTree?: SharedListTree & {
            id: AutoPk
            parentListId: AutoPk | null
            sharedList: AutoPk | null
            linkTarget: AutoPk | null
        },
    ) {
        const { contentSharing } = this.dependencies.storageModules
        if (!sharedList.private) {
            return true
        }
        const userId = await this.dependencies.getCurrentUserId()
        if (!userId) {
            return false
        }
        if (sharedList.creator.id === userId) {
            return true
        }
        const userReference: UserReference = {
            type: 'user-reference',
            id: userId,
        }

        const listRoles = await contentSharing.getListRolesLineageForUsers({
            userReference,
            sharedListTree,
            baseListReference: sharedList.reference,
        })
        return listRoles.length > 0
    }

    private async getCloudflareWorkerUrl(): Promise<string> {
        const config = this.dependencies.getConfig()
        return config.deployment?.environment === 'production'
            ? CLOUDFLARE_WORKER_URLS.production
            : CLOUDFLARE_WORKER_URLS.staging
    }

    loadAnnotationsWithThreads: ContentSharingBackendInterface['loadAnnotationsWithThreads'] =
        async (params) => {
            const { contentSharing } = this.dependencies.storageModules

            const listReference = {
                type: 'shared-list-reference' as const,
                id: params.listId,
            }
            const sharedList = await contentSharing.getSharedList(listReference)
            if (!sharedList) {
                return { status: 'not-found' }
            }
            if (!(await this._checkListReadAccess(sharedList))) {
                return { status: 'permission-denied' }
            }

            const annotationsResult = await this._loadPageAnnotations(
                listReference,
                mapValues(params.annotationIds, (ids) =>
                    ids.map((id) => ({
                        type: 'shared-annotation-reference' as const,
                        id,
                    })),
                ),
                Object.keys(params.annotationIds),
            )
            const data: AnnotationsWithThreadsData = {
                annotations: annotationsResult.annotations,
                threads: annotationsResult.threads,
                usersToLoad: [...annotationsResult.usersToLoad],
            }

            return { status: 'success', data }
        }

    private async _loadPageAnnotations(
        listReference: SharedListReference,
        annotationsReferencesByPage: {
            [normalizedPageUrl: string]: SharedAnnotationReference[]
        },
        normalizedPageUrls: string[],
    ) {
        const toFetch: Array<{
            normalizedPageUrl: string
            sharedAnnotation: SharedAnnotationReference
        }> = flatten(
            normalizedPageUrls.map((normalizedPageUrl) =>
                (annotationsReferencesByPage[normalizedPageUrl] ?? []).map(
                    (annotationReference) => ({
                        normalizedPageUrl,
                        sharedAnnotation: annotationReference,
                    }),
                ),
            ),
        )

        const promisesByPage: {
            [normalizedUrl: string]: Promise<GetAnnotationsResult>[]
        } = {}
        const annotationChunks: Promise<GetAnnotationsResult>[] = []
        const { contentSharing } = this.dependencies.storageModules
        for (const entryChunk of chunk(toFetch, 10)) {
            const pageUrlsInChuck = new Set(
                entryChunk.map((entry) => entry.normalizedPageUrl),
            )
            const promise = contentSharing.getAnnotations({
                references: entryChunk.map((entry) => entry.sharedAnnotation),
            })
            for (const normalizedPageUrl of pageUrlsInChuck) {
                promisesByPage[normalizedPageUrl] =
                    promisesByPage[normalizedPageUrl] ?? []
                promisesByPage[normalizedPageUrl].push(promise)
            }
            annotationChunks.push(promise)
        }

        const annotations: GetAnnotationsResult = {}
        const pageAnnotationPromises: {
            [normalizedPageUrl: string]: Promise<void>
        } = {}
        const usersToLoad = new Set<UserReference['id']>()
        for (const normalizedPageUrl in promisesByPage) {
            pageAnnotationPromises[normalizedPageUrl] = (async (
                pagePromises: Promise<GetAnnotationsResult>[],
            ) => {
                const annotationChunks = await Promise.all(pagePromises)
                const newAnnotations: GetAnnotationsResult = {}
                for (const annotationChunk of annotationChunks) {
                    for (const [annotationId, annotation] of Object.entries(
                        annotationChunk,
                    )) {
                        annotations[annotationId] = annotation
                    }
                }
                for (const newAnnotation of Object.values(newAnnotations)) {
                    usersToLoad.add(newAnnotation.creator.id)
                }
            })(promisesByPage[normalizedPageUrl])
        }
        await Promise.all(Object.values(pageAnnotationPromises))

        const annotationReferences = flatten(
            Object.values(annotationsReferencesByPage),
        ).map((references) => references)

        const threads =
            await this.dependencies.storageModules.contentConversations.getThreadsForAnnotations(
                {
                    annotationReferences,
                    sharedListReference: listReference,
                },
            )
        return {
            usersToLoad,
            threads,
            annotations,
        }
    }

    loadAnnotationReplies: ContentSharingBackendInterface['loadAnnotationReplies'] =
        async (params) => {
            const { contentSharing, contentConversations } =
                this.dependencies.storageModules

            if (!params.listId) {
                // TODO: decide whether we still want to support this
                return { status: 'success', data: { replies: [] } }
            }

            const listReference = params.listId && {
                type: 'shared-list-reference' as const,
                id: params.listId,
            }
            if (listReference) {
                const sharedList =
                    await contentSharing.getSharedList(listReference)
                if (!sharedList) {
                    return { status: 'not-found' }
                }
                if (!(await this._checkListReadAccess(sharedList))) {
                    return { status: 'permission-denied' }
                }
            }

            return {
                status: 'success',
                data: {
                    replies: await contentConversations.getRepliesByAnnotation({
                        sharedListReference: listReference,
                        annotationReference: {
                            type: 'shared-annotation-reference',
                            id: params.annotationId,
                        },
                    }),
                },
            }
        }

    loadPageAnnotationRefsForLists: ContentSharingBackendInterface['loadPageAnnotationRefsForLists'] =
        async ({ listIds, normalizedPageUrl }) => {
            const { contentSharing } = this.dependencies.storageModules

            const sharedLists = await contentSharing.getSharedLists(
                listIds.map((id) => ({ type: 'shared-list-reference', id })),
            )
            const returnValue: LoadPageAnnotationRefsForListsResult = {}
            const readableListReferences: SharedListReference[] = []

            for (const sharedList of sharedLists) {
                if (await this._checkListReadAccess(sharedList)) {
                    readableListReferences.push({
                        type: 'shared-list-reference',
                        id: sharedList.reference.id,
                    })
                } else {
                    returnValue[sharedList.reference.id] = {
                        status: 'permission-denied',
                    }
                }
            }

            const listEntriesByPageByList =
                await contentSharing.getAnnotationListEntriesForListsOnPage({
                    normalizedPageUrl,
                    listReferences: readableListReferences,
                })

            // Set any missing list data to 'not-found'
            for (const listId of listIds) {
                const entries = listEntriesByPageByList[listId]
                if (entries == null) {
                    returnValue[listId] = { status: 'not-found' }
                    continue
                }
                returnValue[listId] = {
                    status: 'success',
                    data: entries.map((entry) => entry.sharedAnnotation),
                }
            }

            return returnValue
        }

    loadLocalDataForListEntry: ContentSharingBackendInterface['loadLocalDataForListEntry'] =
        async ({ listId, normalizedPageUrl, opts }) => {
            const userId = await this.dependencies.getCurrentUserId()
            if (!userId) {
                return { status: 'permission-denied' }
            }

            const { contentSharing } = this.dependencies.storageModules
            const listReference: SharedListReference = {
                type: 'shared-list-reference',
                id: listId,
            }

            const sharedList =
                await contentSharing.getListByReference(listReference)
            if (!(await this._checkListReadAccess(sharedList))) {
                return { status: 'permission-denied' }
            }

            const [sharedListEntry, personalList, annotationListEntries] =
                await Promise.all([
                    contentSharing.getListEntryByListAndUrl({
                        listReference,
                        normalizedPageUrl,
                    }),
                    opts.needLocalList
                        ? contentSharing.getUserPersonalListBySharedListRef({
                              listReference,
                              userReference: {
                                  type: 'user-reference',
                                  id: userId,
                              },
                          })
                        : Promise.resolve(),
                    opts.needAnnotsFlag
                        ? contentSharing.getAnnotationListEntriesForListsOnPage(
                              {
                                  listReferences: [listReference],
                                  normalizedPageUrl,
                              },
                          )
                        : Promise.resolve(),
                ])

            if (
                (opts.needLocalList &&
                    (personalList as PersonalList)?.localId == null) ||
                (opts.needAnnotsFlag &&
                    !annotationListEntries[listId]?.length) ||
                !sharedListEntry
            ) {
                return { status: 'not-found' }
            }

            return {
                status: 'success',
                data: {
                    sharedListEntryId: sharedListEntry.reference.id.toString(),
                    localListId: opts.needLocalList
                        ? (personalList as PersonalList).localId
                        : undefined,
                    hasAnnotationsFromOthers: opts.needAnnotsFlag
                        ? annotationListEntries[listId].some(
                              (entry) => entry.creator.id !== userId,
                          )
                        : undefined,
                },
            }
        }

    loadEntriesForLists: ContentSharingBackendInterface['loadEntriesForLists'] =
        async ({ listIds }) => {
            const returnVal: LoadEntriesForListsResult = {}
            const userId = await this.dependencies.getCurrentUserId()
            if (!userId) {
                return returnVal
            }

            const { contentSharing } = this.dependencies.storageModules
            for (const { listId, from } of listIds) {
                const listReference: SharedListReference = {
                    id: listId,
                    type: 'shared-list-reference',
                }

                // Ensure we aren't letting users read lists that they don't have access to
                const listData =
                    await contentSharing.getListByReference(listReference)
                if (!listData) {
                    returnVal[listId] = { status: 'not-found' }
                    continue
                }
                if (!(await this._checkListReadAccess(listData))) {
                    returnVal[listId] = { status: 'permission-denied' }
                    continue
                }

                const listEntries = await contentSharing.getListEntriesByList({
                    listReference,
                    from,
                })
                const annotationListEntries =
                    await contentSharing.getAnnotationListEntries({
                        listReference,
                        ignoreFromUser: { type: 'user-reference', id: userId },
                        // NOTE: We have to always get all the annotation entries as there's way to determine the true->false case for `followedListEntry.hasAnnotationsFromOthers` if you only have partial results
                        // from: localFollowedList?.lastSync,
                    })
                returnVal[listId] = {
                    status: 'success',
                    data: {
                        annotationListEntries,
                        listEntries,
                    },
                }
            }
            return returnVal
        }

    loadUserFollowedLists: ContentSharingBackendInterface['loadUserFollowedLists'] =
        async () => {
            const userId = await this.dependencies.getCurrentUserId()
            if (!userId) {
                return { status: 'permission-denied' }
            }
            const { contentSharing, activityFollows } =
                this.dependencies.storageModules
            const userReference: UserReference = {
                type: 'user-reference',
                id: userId,
            }

            const [sharedListFollows, ownedSharedLists] = await Promise.all([
                activityFollows.getAllFollowsByCollection({
                    collection: 'sharedList',
                    userReference,
                }),
                contentSharing.getListsByCreator(userReference),
            ])

            // A user can follow their own shared lists, so filter them out to reduce reads
            const ownedSharedListIds = new Set(
                ownedSharedLists.map((list) => list.id),
            )
            const followedSharedLists =
                await contentSharing.getListsByReferences(
                    sharedListFollows
                        .filter(
                            (follow) =>
                                !ownedSharedListIds.has(follow.objectId),
                        )
                        .map((follow) => ({
                            type: 'shared-list-reference',
                            id: follow.objectId,
                        })),
                )

            const allFollowedLists = [
                ...ownedSharedLists,
                ...followedSharedLists.map((list) => ({
                    ...list,
                    id: list.reference.id,
                    creator: list.creator.id,
                })),
            ]
            const permittedFollowedLists = []
            for (const list of allFollowedLists) {
                if (
                    await this._checkListReadAccess({
                        ...list,
                        reference: {
                            id: list.id,
                            type: 'shared-list-reference',
                        },
                        creator: {
                            id: list.creator,
                            type: 'user-reference',
                        },
                    })
                ) {
                    permittedFollowedLists.push(list)
                }
            }

            return { status: 'success', data: permittedFollowedLists }
        }

    deleteListEmailInvite: ContentSharingBackendInterface['deleteListEmailInvite'] =
        async ({ keyString }) => {
            const { contentSharing } = this.dependencies.storageModules

            const currentUserId = await this.dependencies.getCurrentUserId()
            if (!currentUserId) {
                return { status: 'permission-denied' }
            }

            const keyReference: SharedListKeyReference = {
                type: 'shared-list-key-reference',
                id: keyString,
            }
            const invite = await contentSharing.getListInviteByKey(keyReference)
            if (!invite) {
                return { status: 'not-found' }
            }

            const listReference: SharedListReference = {
                type: 'shared-list-reference',
                id: invite.sharedList,
            }
            const list = await contentSharing.getListByReference(listReference)
            if (list.creator.id !== currentUserId) {
                return { status: 'permission-denied' }
            }

            await contentSharing.deleteListInvite({
                keyString,
                listReference,
                inviteReference: {
                    type: 'shared-list-email-invite-reference',
                    id: invite.id,
                },
            })

            return {
                status: 'success',
            }
        }

    createListEmailInvite: ContentSharingBackendInterface['createListEmailInvite'] =
        async ({ email, listId, roleID, now }) => {
            const { contentSharing } = this.dependencies.storageModules
            const listReference: SharedListReference = {
                type: 'shared-list-reference',
                id: listId,
            }
            const userId = await this.dependencies.getCurrentUserId()
            if (!userId) {
                return { status: 'permission-denied' }
            }
            const list = await contentSharing.getSharedList(listReference)
            if (!list || list.creator.id !== userId) {
                return { status: 'permission-denied' }
            }

            const { keyString } = await contentSharing.createListEmailInvite({
                now,
                email,
                roleID,
                listReference: { type: 'shared-list-reference', id: listId },
            })

            let baseURL = ''
            let listTitle = list.title

            if (
                this.dependencies.getConfig().deployment?.environment ===
                'production'
            ) {
                baseURL = 'https://memex.social/c/'
            } else if (
                this.dependencies.getConfig().deployment?.environment ===
                'staging'
            ) {
                baseURL = 'https://staging.memex.social/c/'
            }

            if (list.type === 'page-link') {
                const getPageEntry = await contentSharing.getListEntriesByList({
                    listReference: listReference,
                    from: 0,
                    limit: 1,
                })
                baseURL =
                    baseURL +
                    list.reference.id.toString() +
                    '/p/' +
                    getPageEntry[0].reference.id
                listTitle = getPageEntry[0].entryTitle
            } else {
                baseURL = baseURL + list.reference.id.toString()
            }

            await this.dependencies.sendPrivateListEmailInvite(email, {
                roleID: roleID,
                expiresWhen: Date.now() + LIST_EMAIL_INVITE_VALIDITY_MS,
                spaceName: listTitle,
                spaceURLwithKey: baseURL + '?key=' + keyString.toString(),
            })

            return { status: 'success', keyString }
        }

    // NOTE: This is not used - see processListKey for where the email invite gets accepted
    acceptListEmailInvite: ContentSharingBackendInterface['acceptListEmailInvite'] =
        async ({ keyString, now = Date.now() }) => {
            const { contentSharing } = this.dependencies.storageModules

            const currentUserId = await this.dependencies.getCurrentUserId()
            if (!currentUserId) {
                return { status: 'permission-denied' }
            }

            const keyReference: SharedListKeyReference = {
                type: 'shared-list-key-reference',
                id: keyString,
            }
            const invite = await contentSharing.getListInviteByKey(keyReference)
            if (!invite) {
                return { status: 'not-found' }
            }

            const listReference: SharedListReference = {
                type: 'shared-list-reference',
                id: invite.sharedList,
            }
            const list = await contentSharing.getListByReference(listReference)
            if (list.creator.id === currentUserId) {
                return { status: 'permission-denied' }
            }

            const key = await contentSharing.getListKeyByKeyReference(
                keyReference,
                listReference,
            )
            if (!key.singleUse || key.expiresWhen < now) {
                return { status: 'permission-denied' }
            }

            // NOTE: We currently don't check if the logged in user has the same email as in the invite or notd
            // const {
            //     email: currentUserEmail,
            // } = await this.dependencies.fbAuth().getUser(currentUserId.toString())
            // if (invite.email !== currentUserEmail) {
            //     return { status: 'permission-denied' }
            // }

            await contentSharing.acceptListInvite({
                invite,
                key,
                acceptedWhen: now,
                userReference: { type: 'user-reference', id: currentUserId },
            })

            return { status: 'success' }
        }

    loadListEmailInvites: ContentSharingBackendInterface['loadListEmailInvites'] =
        async ({ listReference }) => {
            const { contentSharing } = this.dependencies.storageModules
            const userId = await this.dependencies.getCurrentUserId()
            if (!userId) {
                return { status: 'permission-denied' }
            }
            const list = await contentSharing.getSharedList(listReference)
            if (!list || list.creator.id !== userId) {
                return { status: 'permission-denied' }
            }

            const invites =
                await contentSharing.getListInvitesByList(listReference)
            const keyReferences: SharedListKeyReference[] = invites.map(
                (invite) => ({
                    type: 'shared-list-key-reference',
                    id: invite.sharedListKey,
                }),
            )

            // Get the list keys associated with these invites and build up a email->role dict
            const listKeys = await contentSharing.getListKeysByKeyReferences(
                keyReferences,
                listReference,
            )
            const listRolesByEmail: { [userId: string]: SharedListRoleID } = {}
            for (const invite of invites) {
                const key = listKeys.find(
                    (key) => key.id === invite.sharedListKey,
                )
                if (!key) {
                    continue
                }
                listRolesByEmail[invite.email] = key.roleID
            }

            let users: UserRecord[] = []
            // For invites with IDs, resolve their emails via FB auth user query
            const invitesWithUserIds = invites.filter(
                (invite) => invite.user != null,
            )
            if (invitesWithUserIds.length) {
                const getUsersResult = await this.dependencies
                    .fbAuth()
                    .getUsers(
                        invitesWithUserIds.map((invite) => ({
                            uid: invite.user,
                        })),
                    )
                users = getUsersResult.users
            }

            const emailByUserId: { [userId: string]: string } = {}
            for (const user of users) {
                emailByUserId[user.uid] = user.email
            }

            return {
                status: 'success',
                data: invites.map((invite) => ({
                    id: invite.id,
                    createdWhen: invite.createdWhen,
                    sharedListKey: invite.sharedListKey,
                    roleID: listRolesByEmail[invite.email],
                    email:
                        invite.user != null
                            ? (emailByUserId[invite.user] ?? invite.email)
                            : invite.email,
                })),
            }
        }

    processListKey: ContentSharingBackendInterface['processListKey'] = async (
        params,
    ) => {
        const userId = await this.getCurrentUserId('process list key')

        return {
            success: await processListKey({
                keyString: params.keyString,
                storageManager: this.dependencies.storageManager,
                storageModules: this.dependencies.storageModules,
                getSqlStorageMananager:
                    this.dependencies.getSqlStorageMananager,
                listReference: {
                    type: 'shared-list-reference',
                    id: params.listId,
                },
                userReference: { type: 'user-reference', id: userId },
                allowOwnKeyProcessing: params.allowOwnKeyProcessing,
                services: this.dependencies.services,
                listType: params.type,
            }),
        }
    }

    addRemoteUrlsToList: ContentSharingBackendInterface['addRemoteUrlsToList'] =
        async ({ fullPageUrls, listReference }) => {
            const userId = await this.getCurrentUserId(
                'add remote URLs to list',
            )
            const [remotePdfUrls, webpageUrls] = partition(
                fullPageUrls,
                (url) => !isMemexPageAPdf({ url }) && doesUrlPointToPdf(url),
            )

            const cfWorkerUrl = await this.getCloudflareWorkerUrl()
            const pdfProxyUrl = `${cfWorkerUrl}${PDF_PROXY_ROUTE}?url=`

            const remotePdfUrlsToMemexData = new Map<
                string,
                {
                    title: string
                    fullBaseLocatorUrl: string
                    normalizedBaseLocatorUrl: string
                }
            >()

            const remoteWebUrlsToMemexData = new Map<
                string,
                {
                    title: string
                    fullPageUrl: string
                    normalizedUrl: string
                    fullContent: string
                    favicon: string
                }
            >()

            for (const fullPageUrl of webpageUrls) {
                try {
                    let title = null
                    let htmlContent = null
                    let $ = null
                    let fullContent = null
                    let favicon = null

                    if (
                        fullPageUrl.includes('twitter.com') ||
                        fullPageUrl.includes('://x.com')
                    ) {
                        title = await fetchTitleFromTwitterAPI(
                            fullPageUrl,
                            this.dependencies.getConfig().deployment
                                ?.environment,
                        )
                    } else {
                        const url = new URL(fullPageUrl)
                        const hostname = url.hostname

                        title = await fetchTitleFromOpenGraphData({
                            originalPageUrl: fullPageUrl,
                            fetch: this.dependencies.fetch,
                            appId: this.dependencies.getConfig().content_sharing
                                ?.opengraph_app_id,
                            fullRender: OG_FULLRENDER_DOMAINS.some(
                                (domain) => hostname === domain,
                            ),
                        })
                    }

                    remoteWebUrlsToMemexData.set(fullPageUrl, {
                        title,
                        fullPageUrl,
                        normalizedUrl:
                            this.dependencies.normalizeUrl(fullPageUrl),
                        fullContent,
                        favicon: favicon
                            ? new URL(favicon, fullPageUrl).href
                            : undefined, // Resolve relative favicon URL to absolute
                    })
                } catch (error) {
                    console.error(
                        `Failed to fetch metadata for ${fullPageUrl}:`,
                        error,
                    )
                    // Handle error or continue loop
                }
            }

            // For each PDF, generate the shared locators and fingerprints using fetched PDF data
            const batch: OperationBatch = []
            for (const fullPageUrl of remotePdfUrls) {
                let pdfContent: Awaited<
                    ReturnType<typeof this.dependencies.fetchPDFData>
                >
                try {
                    pdfContent = await this.dependencies.fetchPDFData(
                        fullPageUrl,
                        pdfProxyUrl,
                    )
                } catch (err) {
                    continue
                }
                const fingerprints = pdfContent.pdfMetadata.fingerprints
                const fullBaseLocatorUrl = buildBaseLocatorUrl(
                    fingerprints[0],
                    ContentLocatorFormat.PDF,
                )
                const normalizedBaseLocatorUrl =
                    this.dependencies.normalizeUrl(fullBaseLocatorUrl)

                remotePdfUrlsToMemexData.set(fullPageUrl, {
                    normalizedBaseLocatorUrl,
                    fullBaseLocatorUrl: fullBaseLocatorUrl,
                    title: pdfContent.title,
                })

                for (const fingerprint of fingerprints) {
                    batch.push(
                        ...[listReference.id, null].map((sharedList) => ({
                            collection: 'sharedContentFingerprint',
                            operation: 'createObject' as const,
                            args: {
                                sharedList,
                                creator: userId,
                                normalizedUrl: normalizedBaseLocatorUrl,
                                fingerprintScheme: FingerprintSchemeType.PdfV1,
                                fingerprint,
                            },
                        })),
                    )
                }

                batch.push(
                    ...[listReference.id, null].map((sharedList) => ({
                        collection: 'sharedContentLocator',
                        operation: 'createObject' as const,
                        args: {
                            sharedList,
                            creator: userId,
                            originalUrl: fullPageUrl,
                            normalizedUrl: normalizedBaseLocatorUrl,
                            locationScheme: LocationSchemeType.NormalizedUrlV1,
                        },
                    })),
                )
            }

            const sharedListEntries: {
                [normalizedUrl: string]: SharedListEntry &
                    IdField & { pdfOriginalUrl: string }
            } = {}

            // Perform storage ops to create sharedPageInfos, sharedListEntries, sharedContentLocators etc.
            const listEntryIds =
                await this.dependencies.storageModules.contentSharing.createListEntries(
                    {
                        listReference,
                        userReference: { type: 'user-reference', id: userId },
                        ensurePageInfoExists: true,
                        listEntries: [
                            ...webpageUrls.map((fullPageUrl) => {
                                const data =
                                    remoteWebUrlsToMemexData.get(fullPageUrl)
                                if (!data) {
                                    return null
                                }
                                sharedListEntries[data.fullPageUrl] = {
                                    entryTitle: data.title,
                                    originalUrl: data.fullPageUrl,
                                    normalizedUrl: data.normalizedUrl,
                                    createdWhen: Date.now(),
                                    updatedWhen: Date.now(),
                                    id: null,
                                    pdfOriginalUrl: null,
                                }

                                return {
                                    entryTitle: data.title,
                                    originalUrl: data.fullPageUrl,
                                    normalizedUrl: data.normalizedUrl,
                                }
                            }),
                            ...remotePdfUrls
                                .map((fullPdfUrl) => {
                                    const data =
                                        remotePdfUrlsToMemexData.get(fullPdfUrl)
                                    if (!data) {
                                        return null
                                    }

                                    sharedListEntries[data.fullBaseLocatorUrl] =
                                        {
                                            entryTitle: data.title,
                                            originalUrl:
                                                data.fullBaseLocatorUrl,
                                            normalizedUrl:
                                                data.normalizedBaseLocatorUrl,
                                            createdWhen: Date.now(),
                                            updatedWhen: Date.now(),
                                            id: null,
                                            pdfOriginalUrl: fullPdfUrl,
                                        }

                                    return {
                                        entryTitle: data.title,
                                        originalUrl: data.fullBaseLocatorUrl,
                                        normalizedUrl:
                                            data.normalizedBaseLocatorUrl,
                                    }
                                })
                                .filter((e) => e != null),
                        ],
                    },
                )

            for (let normalizedPageUrl in listEntryIds.info) {
                const listEntry = listEntryIds.info[normalizedPageUrl]
                    .object as SharedListEntry & IdField

                const isPDF = normalizedPageUrl.includes('memex.cloud')
                let pageData = null
                if (isPDF) {
                    const originalPDFUrl =
                        sharedListEntries[listEntry.originalUrl].pdfOriginalUrl

                    sharedListEntries[listEntry.originalUrl].id = listEntry.id
                    sharedListEntries[originalPDFUrl] =
                        sharedListEntries[listEntry.originalUrl]
                    delete sharedListEntries[listEntry.originalUrl]
                } else {
                    sharedListEntries[listEntry.originalUrl].id = listEntry.id
                }
            }

            let batchResponse = null
            if (batch.length) {
                batchResponse =
                    await this.dependencies.storageManager.operation(
                        'executeBatch',
                        batch,
                    )
            }

            return sharedListEntries
        }

    createPageLink: ContentSharingBackendInterface['createPageLink'] = async ({
        fullPageUrl,
        uploadedPdfParams,
        now = Date.now(),
        ...extraParams
    }) => {
        const config = this.dependencies.getConfig()
        const userId: AutoPk =
            extraParams.pageLinkType === 'bsky'
                ? (
                      await this.dependencies.storageModules.users.ensureUser(
                          BSKY_LIST_OWNER_USER,
                          {
                              type: 'user-reference',
                              id: BSKY_LIST_OWNER_USER.id,
                          },
                      )
                  ).id
                : await this.getCurrentUserId('create page link')
        const normalizedUrl = this.dependencies.normalizeUrl(fullPageUrl)
        const listTitle = createPageLinkListTitle()
        const isPdf = doesUrlPointToPdf(fullPageUrl)
        const isUploadedPdf = isPdf && uploadedPdfParams != null
        const batch: OperationBatch = []
        let existingPageInfo: SharedPageInfo = null
        let normalizedBaseLocatorUrl: string = null
        let fullBaseLocatorUrl: string = null
        let fingerprints: string[] = null
        let pageTitle: string = null

        if (!isPdf) {
            existingPageInfo =
                (
                    await this.dependencies.storageModules.contentSharing.getPageInfoByCreatorAndUrl(
                        {
                            normalizedUrl,
                            creatorReference: {
                                type: 'user-reference',
                                id: userId,
                            },
                        },
                    )
                )?.pageInfo ?? null

            if (existingPageInfo) {
                pageTitle = existingPageInfo.fullTitle ?? null
            } else {
                try {
                    pageTitle = await fetchTitleFromOpenGraphData({
                        fetch: this.dependencies.fetch,
                        originalPageUrl: fullPageUrl,
                        appId: config.content_sharing?.opengraph_app_id,
                    })
                } catch (err) {
                    await this.dependencies.captureException(err)
                }
            }
        } else if (uploadedPdfParams) {
            fingerprints = uploadedPdfParams.fingerprints
            fullBaseLocatorUrl = buildBaseLocatorUrl(
                fingerprints[0],
                ContentLocatorFormat.PDF,
            )
            normalizedBaseLocatorUrl =
                this.dependencies.normalizeUrl(fullBaseLocatorUrl)
            existingPageInfo =
                (
                    await this.dependencies.storageModules.contentSharing.getPageInfoByCreatorAndUrl(
                        {
                            normalizedUrl: normalizedBaseLocatorUrl,
                            creatorReference: {
                                type: 'user-reference',
                                id: userId,
                            },
                        },
                    )
                )?.pageInfo ?? null

            pageTitle = existingPageInfo?.fullTitle ?? uploadedPdfParams.title
        } else {
            const cfWorkerUrl = await this.getCloudflareWorkerUrl()
            const proxyUrl = isUploadedPdf
                ? undefined
                : `${cfWorkerUrl}${PDF_PROXY_ROUTE}?url=`
            const pdfContent = await this.dependencies.fetchPDFData(
                fullPageUrl,
                proxyUrl,
            )
            fingerprints = pdfContent.pdfMetadata.fingerprints
            fullBaseLocatorUrl = buildBaseLocatorUrl(
                fingerprints[0],
                ContentLocatorFormat.PDF,
            )
            normalizedBaseLocatorUrl =
                this.dependencies.normalizeUrl(fullBaseLocatorUrl)
            existingPageInfo =
                (
                    await this.dependencies.storageModules.contentSharing.getPageInfoByCreatorAndUrl(
                        {
                            normalizedUrl: normalizedBaseLocatorUrl,
                            creatorReference: {
                                type: 'user-reference',
                                id: userId,
                            },
                        },
                    )
                )?.pageInfo ?? null

            pageTitle = existingPageInfo?.fullTitle ?? pdfContent.title
        }

        const sharedListPlaceholder = `sharedList`
        const sharedListEntryPlaceholder = `sharedListEntry`

        batch.push(
            {
                placeholder: sharedListPlaceholder,
                collection: 'sharedList',
                operation: 'createObject',
                args: {
                    type: 'page-link',
                    title: listTitle,
                    creator: userId,
                    platform:
                        extraParams.pageLinkType === 'bsky'
                            ? extraParams.pageLinkType
                            : null,
                    createdWhen: '$now',
                    updatedWhen: '$now',
                },
            },
            {
                collection: 'sharedListTree',
                operation: 'createObject',
                args: {
                    parentListId: ROOT_NODE_PARENT_ID,
                    order: DEFAULT_KEY,
                    linkTarget: null,
                    path: null,
                    creator: userId,
                    createdWhen: '$now',
                    updatedWhen: '$now',
                },
                replace: [
                    {
                        path: 'sharedList',
                        placeholder: sharedListPlaceholder,
                    },
                ],
            },
            {
                placeholder: sharedListEntryPlaceholder,
                collection: 'sharedListEntry',
                operation: 'createObject',
                args: {
                    normalizedUrl: normalizedBaseLocatorUrl ?? normalizedUrl,
                    entryTitle: pageTitle,
                    originalUrl: fullBaseLocatorUrl ?? fullPageUrl,
                    creator: userId,
                    createdWhen: '$now',
                    updatedWhen: '$now',
                },
                replace: [
                    {
                        path: 'sharedList',
                        placeholder: sharedListPlaceholder,
                    },
                ],
            },
        )

        if (!existingPageInfo) {
            batch.push({
                collection: 'sharedPageInfo',
                operation: 'createObject',
                args: {
                    normalizedUrl: normalizedBaseLocatorUrl ?? normalizedUrl,
                    originalUrl: fullBaseLocatorUrl ?? fullPageUrl,
                    fullTitle: pageTitle,
                    creator: userId,
                    createdWhen: '$now',
                    updatedWhen: '$now',
                },
            })
        }

        if (extraParams.pageLinkType === 'bsky') {
            batch.push({
                collection: 'blueskyList',
                operation: 'createObject',
                args: {
                    linkPostRef: extraParams.bskyPostRef,
                    botMentionPostRef: extraParams.bskyBotMentionPostRef,
                    createdWhen: '$now',
                    updatedWhen: '$now',
                },
                replace: [
                    {
                        path: 'sharedList',
                        placeholder: sharedListPlaceholder,
                    },
                ],
            })
        }

        if (isPdf && !isUploadedPdf) {
            batch.push(
                {
                    collection: 'sharedContentLocator',
                    operation: 'createObject',
                    args: {
                        creator: userId,
                        originalUrl: fullPageUrl,
                        normalizedUrl: normalizedBaseLocatorUrl,
                        locationScheme: LocationSchemeType.NormalizedUrlV1,
                    },
                    replace: [
                        {
                            path: 'sharedList',
                            placeholder: sharedListPlaceholder,
                        },
                    ],
                },
                {
                    collection: 'sharedContentLocator',
                    operation: 'createObject',
                    args: {
                        creator: userId,
                        originalUrl: fullPageUrl,
                        normalizedUrl: normalizedBaseLocatorUrl,
                        locationScheme: LocationSchemeType.NormalizedUrlV1,
                        sharedList: null,
                    },
                },
            )
        }
        if (isUploadedPdf) {
            batch.push(
                {
                    collection: 'sharedContentLocator',
                    operation: 'createObject',
                    args: {
                        creator: userId,
                        location: uploadedPdfParams.uploadId,
                        originalUrl: fullBaseLocatorUrl,
                        normalizedUrl: normalizedBaseLocatorUrl,
                        locationScheme: LocationSchemeType.UploadStorage,
                    },
                    replace: [
                        {
                            path: 'sharedList',
                            placeholder: sharedListPlaceholder,
                        },
                    ],
                },
                {
                    collection: 'sharedContentLocator',
                    operation: 'createObject',
                    args: {
                        creator: userId,
                        location: uploadedPdfParams.uploadId,
                        originalUrl: fullBaseLocatorUrl,
                        normalizedUrl: normalizedBaseLocatorUrl,
                        locationScheme: LocationSchemeType.UploadStorage,
                        sharedList: null,
                    },
                },
            )
        }

        batch.push({
            collection: 'sharedListKey',
            operation: 'createObject',
            args: {
                disabled: false,
                roleID: SharedListRoleID.ReadWrite,
                createdWhen: '$now',
                updatedWhen: '$now',
            },
            replace: [
                {
                    path: 'sharedList',
                    placeholder: sharedListPlaceholder,
                },
            ],
        })

        const createSharedListRoleEntry = (collection: string): any => ({
            collection,
            operation: 'createObject',
            args: {
                user: userId,
                roleID: SharedListRoleID.Owner,
                createdWhen: '$now',
                updatedWhen: '$now',
            },
            replace: [
                {
                    path: 'sharedList',
                    placeholder: sharedListPlaceholder,
                },
            ],
        })

        if (extraParams.pageLinkType !== 'bsky') {
            batch.push(
                createSharedListRoleEntry('sharedListRole'),
                createSharedListRoleEntry('sharedListRoleByUser'),
            )
        }

        const batchResult = await this.dependencies.storageManager.operation(
            'executeBatch',
            batch,
        )
        const {
            [sharedListPlaceholder]: sharedList,
            [sharedListEntryPlaceholder]: sharedListEntry,
        } = batchResult.info

        // Bsky links don't need to create any personal cloud DB data, so end here
        if (extraParams.pageLinkType === 'bsky') {
            return {
                remoteListId: sharedList.object.id,
                remoteListEntryId: sharedListEntry.object.id,
            }
        }

        // Now create all the personal cloud DB data
        const storageUtils = await createPersonalCloudStorageUtils({
            userId,
            storageManager: this.dependencies.storageManager,
            getSqlStorageMananager: this.dependencies.getSqlStorageMananager,
        })

        const personalList = await storageUtils.create<PersonalList & IdField>(
            'personalList',
            {
                name: listTitle,
                type: 'page-link',
                isNestable: true,
                isDeletable: true,
                localId: now,
                createdWhen: now,
                updatedWhen: now,
            },
        )
        await storageUtils.create<PersonalListTree>('personalListTree', {
            localId: now,
            localListId: personalList.localId,
            personalList: personalList.id,
            parentListId: ROOT_NODE_PARENT_ID,
            localParentListId: ROOT_NODE_PARENT_ID,
            order: DEFAULT_KEY,
            localLinkTarget: null,
            linkTarget: null,
            localPath: null,
            path: null,
        })

        let { contentLocator, contentMetadata } =
            await storageUtils.findContentMetadataByNormalizedUrl(
                normalizedBaseLocatorUrl ?? normalizedUrl,
            )
        if (!contentMetadata) {
            contentMetadata = await storageUtils.create(
                'personalContentMetadata',
                {
                    canonicalUrl: fullBaseLocatorUrl ?? fullPageUrl,
                    title: pageTitle,
                    description: null,
                    lang: null,
                },
            )
        }

        const personalCloudDataCreatePromises: Promise<any>[] = []

        if (!contentLocator) {
            if (isPdf) {
                // Create base locator
                contentLocator = await storageUtils.create(
                    'personalContentLocator',
                    {
                        personalContentMetadata: contentMetadata.id,
                        format: ContentLocatorFormat.PDF,
                        originalLocation: fullBaseLocatorUrl,
                        location: normalizedBaseLocatorUrl,
                        locationScheme: LocationSchemeType.NormalizedUrlV1,
                        locationType: ContentLocatorType.MemexCloud,
                        primary: true,
                        valid: true,
                        version: 0,
                        lastVisited: now,
                        localId: null,
                        contentSize: null,
                        fingerprint: null,
                        fingerprintScheme: null,
                    },
                )
                // Create fingerprint locators
                for (let i = 0; i < fingerprints.length; i++) {
                    personalCloudDataCreatePromises.push(
                        storageUtils.create('personalContentLocator', {
                            personalContentMetadata: contentMetadata.id,
                            format: ContentLocatorFormat.PDF,
                            originalLocation: fullPageUrl,
                            location: normalizedUrl,
                            locationScheme: isUploadedPdf
                                ? LocationSchemeType.FilesystemPathV1
                                : LocationSchemeType.NormalizedUrlV1,
                            locationType: isUploadedPdf
                                ? ContentLocatorType.Local
                                : ContentLocatorType.Remote,
                            primary: true,
                            valid: true,
                            version: 0,
                            lastVisited: now,
                            localId: now + i,
                            contentSize: null,
                            fingerprint: fingerprints[i],
                            fingerprintScheme: FingerprintSchemeType.PdfV1,
                        }),
                    )
                }
                if (isUploadedPdf) {
                    personalCloudDataCreatePromises.push(
                        storageUtils.create('personalContentLocator', {
                            personalContentMetadata: contentMetadata.id,
                            format: ContentLocatorFormat.PDF,
                            originalLocation: fullBaseLocatorUrl,
                            location: uploadedPdfParams.uploadId,
                            locationScheme: LocationSchemeType.UploadStorage,
                            locationType: ContentLocatorType.Remote,
                            status: 'uploaded', // Optimistically setting as upload would be happening in parallel in another process
                            primary: true,
                            valid: true,
                            version: 0,
                            lastVisited: now,
                            localId: now + fingerprints.length,
                            contentSize: null,
                            fingerprint: null,
                            fingerprintScheme: null,
                        }),
                    )
                }
            } else {
                contentLocator = await storageUtils.create(
                    'personalContentLocator',
                    {
                        personalContentMetadata: contentMetadata.id,
                        format: ContentLocatorFormat.HTML,
                        originalLocation: fullPageUrl,
                        location: normalizedUrl,
                        locationScheme: LocationSchemeType.NormalizedUrlV1,
                        locationType: ContentLocatorType.Remote,
                        primary: true,
                        valid: true,
                        version: 0,
                        lastVisited: now,
                        localId: null,
                        contentSize: null,
                        fingerprint: null,
                        fingerprintScheme: null,
                    },
                )
            }
        }
        personalCloudDataCreatePromises.push(
            storageUtils.create('personalContentRead', {
                personalContentMetadata: contentMetadata.id,
                personalContentLocator: contentLocator.id,
                readWhen: now,
            }),
        )
        personalCloudDataCreatePromises.push(
            storageUtils.create('personalListEntry', {
                personalList: personalList.id,
                personalContentMetadata: contentMetadata.id,
            }),
        )
        personalCloudDataCreatePromises.push(
            storageUtils.create('personalListShare', {
                personalList: personalList.id,
                remoteId: sharedList.object.id,
            }),
        )
        personalCloudDataCreatePromises.push(
            storageUtils.create('personalFollowedList', {
                sharedList: sharedList.object.id,
                type: 'page-link',
            }),
        )

        await Promise.all(personalCloudDataCreatePromises)

        return {
            remoteListId: sharedList.object.id,
            remoteListEntryId: sharedListEntry.object.id,
        }
    }
}
