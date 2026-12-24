import chunk from 'lodash/chunk'
import StorageManager from '@worldbrain/storex/ts'
import { AutoPk } from '../storage/types'
import {
    SharedAnnotation,
    SharedAnnotationListEntry,
    SharedList,
    SharedListEntry,
} from '../content-sharing/types'
import { santize } from './sanitization'
import * as apiTypes from './api-types'
import { ConversationReply } from '../content-conversations/types'
import {
    createDownloadStorageUtils,
    DownloadStorageUtils,
} from '../personal-cloud/backend/translation-layer/storage-utils'
import {
    PersonalAnnotation,
    PersonalContentLocator,
    PersonalContentMetadata,
    PersonalList,
    PersonalListEntry,
} from '../web-interface/types/storex-generated/personal-cloud'
import { PublicApiStorage } from './storage'
import { authenticatePersonalApiKey } from './utils'

export async function handleApiRequest(params: {
    storageManager: StorageManager
    request: apiTypes.ApiRequest
    apiStorage: Pick<PublicApiStorage, 'getPersonalKey'>
    providedKey: { id: AutoPk; secretPlain: string }
    autoPkType: 'number' | 'string'
}): Promise<apiTypes.ApiResponse> {
    const { request, storageManager } = params
    if (!params.providedKey.id && !params.providedKey.secretPlain) {
        return { error: 'missing-key' }
    }
    if (!params.providedKey.id) {
        return { error: 'missing-key-id' }
    }
    if (!params.providedKey.secretPlain) {
        return { error: 'missing-key-secret' }
    }
    const userReference = await authenticatePersonalApiKey(params)
    if (!userReference) {
        return { error: 'invalid-key' }
    }

    const storageUtils = new ApiStorageUtils({
        storageManager: params.storageManager,
        downloadUtils: await createDownloadStorageUtils({
            storageManager: params.storageManager,
            userId: userReference.id,
            autoPkType: params.autoPkType,
        }),
    })
    const success = (
        result: apiTypes.ApiSuccessResult,
    ): apiTypes.ApiResponse => {
        return {
            error: null,
            readCount: storageUtils.readCount,
            writeCount: storageUtils.writeCount,
            ...result,
        }
    }

    const optionalOrder = {
        type: 'string' as const,
        optional: true as const,
        enum: ['asc', 'desc'],
    }
    const optionalBool = {
        type: 'boolean' as const,
        optional: true as const,
    }
    const optionalNumber = {
        type: 'number' as const,
        optional: true as const,
    }
    if (request.path === '/shared/space/get') {
        const { errors, ...reqParams } = santize(
            request.params,
            {
                spaceId: { type: 'auto-pk' },
                withSpace: optionalBool,
                withPages: optionalBool,
                // pageOrder: optionalOrder,
                pagesFromWhen: optionalNumber,
                pagesToWhen: optionalNumber,
                maxPageCount: optionalNumber,
                withAnnotations: optionalBool,
                // annotationOrder: optionalOrder,
                withReplies: optionalBool,
                // replyOrder: optionalOrder,
            },
            { autoPkType: params.autoPkType },
        )
        if (errors) {
            return { error: 'invalid-params', errors }
        }
        const list: SharedList & {
            creator: AutoPk
        } = await storageUtils.findSingleSharedObject('sharedList', {
            id: reqParams.spaceId,
        })
        if (!list) {
            return {
                error: 'space-not-found',
                spaceId: reqParams.spaceId as string,
            }
        }
        if (list.private) {
            return {
                error: 'space-access-denied',
                spaceId: reqParams.spaceId as string,
            }
        }
        const listDirection: SortDirection = 'desc'
        const listWhere: FindObjectsWhere = {
            sharedList: reqParams.spaceId,
        }
        if (reqParams.pagesFromWhen || reqParams.pagesToWhen) {
            listWhere.createdWhen = getWhereRangeField({
                fromWhen: reqParams.pagesFromWhen,
                toWhen: reqParams.pagesToWhen,
            })
        }
        const entries: Array<
            SharedListEntry & {
                creator: AutoPk
            }
        > =
            reqParams.withPages ||
            reqParams.withAnnotations ||
            reqParams.withReplies
                ? await storageUtils.findMultiSharedObjects(
                      'sharedListEntry',
                      listWhere,
                      {
                          order: [['createdWhen', listDirection]],
                          limit: Math.min(reqParams.maxPageCount ?? 10, 50),
                      },
                  )
                : []
        const result: apiTypes.ApiGetSharedSpaceResult = {
            type: 'get-shared-space-result',
            space: reqParams.withSpace
                ? {
                      type: 'shared-space',
                      sharedSpaceId: reqParams.spaceId as string,
                      creatorId: list.creator as string,
                      title: list.title,
                  }
                : null,
            pages: [],
            annotations: [],
            replies: [],
        }
        for (const entry of entries) {
            result.pages.push({
                type: 'shared-space-page',
                normalizedPageUrl: entry.normalizedUrl,
                sharedSpaceId: reqParams.spaceId as string,
                createdWhen: entry.createdWhen,
                updatedWhen: entry.updatedWhen,
                creatorId: entry.creator as string,
                title: entry.entryTitle ?? entry.normalizedUrl,
                originalPageUrl: entry.normalizedUrl,
            })
        }
        const normalizedPageUrls =
            reqParams.withAnnotations || reqParams.withReplies
                ? entries.map((entry) => entry.normalizedUrl)
                : []
        if (reqParams.withAnnotations || reqParams.withReplies) {
            const annotationEntries: Array<
                SharedAnnotationListEntry & {
                    sharedAnnotation: AutoPk
                }
            > = await storageUtils.chuckedFindMultiSharedObjects({
                collection: 'sharedAnnotationListEntry',
                where: { sharedList: reqParams.spaceId },
                in: {
                    key: 'normalizedPageUrl',
                    values: normalizedPageUrls,
                },
            })
            const annotations: Array<
                SharedAnnotation & {
                    id: AutoPk
                    creator: AutoPk
                }
            > = await storageUtils.chuckedFindMultiSharedObjects({
                collection: 'sharedAnnotation',
                in: {
                    key: 'id',
                    values: annotationEntries.map(
                        (entry) => entry.sharedAnnotation,
                    ),
                },
            })
            if (reqParams.withAnnotations) {
                for (const annotation of annotations) {
                    result.annotations.push({
                        type: 'shared-space-annotation',
                        sharedAnnotationId: annotation.id as string,
                        normalizedPageUrl: annotation.normalizedPageUrl,
                        sharedSpaceId: reqParams.spaceId as string,
                        creatorId: annotation.creator as string,
                        createdWhen: annotation.createdWhen,
                        updatedWhen: annotation.updatedWhen,
                        comment: { value: annotation.comment },
                        highlight: annotation.body,
                        selector: annotation.selector,
                    })
                }
            }
            if (reqParams.withReplies) {
                const converstationReplies = (
                    await Promise.all(
                        annotations.map(
                            (
                                annotation,
                            ): Promise<
                                Array<
                                    ConversationReply & {
                                        id: AutoPk
                                        sharedAnnotation: AutoPk
                                        sharedList: AutoPk
                                    }
                                >
                            > =>
                                storageUtils.findMultiSharedObjects(
                                    'conversationReply',
                                    {
                                        sharedAnnotation: annotation.id,
                                    },
                                ),
                        ),
                    )
                ).flat()
                for (const reply of converstationReplies) {
                    result.replies.push({
                        type: 'shared-annotation-reply',
                        replyId: reply.id as string,
                        sharedAnnotationId: reply.sharedAnnotation as string,
                        sharedSpaceId: reply.sharedList as string,
                        normalizedPageUrl: reply.normalizedPageUrl,
                        content: { value: reply.content },
                    })
                }
            }
        }
        return success(result)
    }
    if (request.path === '/personal/content/list') {
        const { errors, ...reqParams } = santize(
            request.params,
            {
                contentFromWhen: optionalNumber,
                contentToWhen: optionalNumber,
                maxContentCount: optionalNumber,
                withMetadata: optionalBool,
                withLocators: optionalBool,
                withAnnotations: optionalBool,
                withPersonalSpaceIds: optionalBool,
            },
            { autoPkType: params.autoPkType },
        )
        if (errors) {
            return { error: 'invalid-params', errors }
        }
        const result: apiTypes.ApiListPersonalContentResult = {
            type: 'personal-content-list-result',
            metadata: [],
            locators: [],
            annotations: [],
            personalSpaceEntries: [],
        }
        const listDirection: SortDirection = 'desc'
        const listWhere: FindObjectsWhere = {}
        if (reqParams.contentFromWhen || reqParams.contentToWhen) {
            listWhere.createdWhen = getWhereRangeField({
                fromWhen: reqParams.contentFromWhen,
                toWhen: reqParams.contentToWhen,
            })
        }
        const metadataList: Array<
            PersonalContentMetadata & {
                id: AutoPk
            }
        > = await storageUtils.findMultiPersonalObjects(
            'personalContentMetadata',
            listWhere,
            {
                order: [['createdWhen', listDirection]],
                limit: Math.min(reqParams.maxContentCount ?? 10, 50),
            },
        )
        if (reqParams.withMetadata) {
            for (const contentMetadata of metadataList) {
                result.metadata.push({
                    type: 'personal-content-metadata',
                    createdWhen: contentMetadata.createdWhen,
                    updatedWhen: contentMetadata.updatedWhen,
                    personalContentId: contentMetadata.id as string,
                    canonicalUrl: contentMetadata.canonicalUrl,
                    title: contentMetadata.title,
                })
            }
        }
        if (reqParams.withLocators) {
            const locators: Array<
                PersonalContentLocator & {
                    personalContentMetadata: AutoPk
                }
            > = await storageUtils.chuckedFindMultiPersonalObjects({
                collection: 'personalContentLocator',
                in: {
                    key: 'personalContentMetadata',
                    values: metadataList.map((metadata) => metadata.id),
                },
            })
            for (const locator of locators) {
                result.locators.push({
                    type: 'personal-content-locator',
                    createdWhen: locator.createdWhen,
                    updatedWhen: locator.updatedWhen,
                    personalContentId:
                        locator.personalContentMetadata as string,
                    locationType:
                        locator.locationType as apiTypes.ApiContentLocationType,
                    locationScheme:
                        locator.locationScheme as apiTypes.ApiContentLocationSchemeType,
                    location: locator.location,
                    originalLocation: locator.originalLocation,
                    format: locator.format as apiTypes.ApiContentLocatorFormat,
                })
            }
        }
        if (reqParams.withAnnotations) {
            const annotations: Array<
                PersonalAnnotation & {
                    personalContentMetadata: AutoPk
                }
            > = await storageUtils.chuckedFindMultiPersonalObjects({
                collection: 'personalAnnotation',
                in: {
                    key: 'personalContentMetadata',
                    values: metadataList.map((metadata) => metadata.id),
                },
            })
            for (const annotation of annotations) {
                result.annotations.push({
                    type: 'personal-annotation',
                    createdWhen: annotation.createdWhen,
                    updatedWhen: annotation.updatedWhen,
                    comment: { value: annotation.comment },
                    highlight: annotation.body,
                })
            }
        }
        if (reqParams.withPersonalSpaceIds) {
            const listEntries: Array<
                PersonalListEntry & {
                    personalContentMetadata: AutoPk
                    personalList: AutoPk
                }
            > = await storageUtils.chuckedFindMultiPersonalObjects({
                collection: 'personalListEntry',
                in: {
                    key: 'personalContentMetadata',
                    values: metadataList.map((metadata) => metadata.id),
                },
            })
            for (const listEntry of listEntries) {
                result.personalSpaceEntries.push({
                    type: 'personal-space-entry',
                    createdWhen: listEntry.createdWhen,
                    updatedWhen: listEntry.updatedWhen,
                    personalContentId:
                        listEntry.personalContentMetadata as string,
                    personalSpaceId: listEntry.personalList as string,
                })
            }
        }
        return success(result)
    }
    if (request.path === '/personal/space/list') {
        const { errors, ...reqParams } = santize(
            request.params,
            {
                spacesFromWhen: optionalNumber,
                spacesToWhen: optionalNumber,
                maxSpaceCount: optionalNumber,
            },
            { autoPkType: params.autoPkType },
        )
        if (errors) {
            return { error: 'invalid-params', errors }
        }
        const result: apiTypes.ApiListPersonalSpacesResult = {
            type: 'personal-space-list-result',
            personalSpaces: [],
        }
        const listDirection: SortDirection = 'desc'
        const listWhere: FindObjectsWhere = {}
        if (reqParams.spacesFromWhen || reqParams.spacesToWhen) {
            listWhere.createdWhen = getWhereRangeField({
                fromWhen: reqParams.spacesFromWhen,
                toWhen: reqParams.spacesToWhen,
            })
        }
        const lists: Array<
            PersonalList & {
                id: AutoPk
            }
        > = await storageUtils.findMultiPersonalObjects(
            'personalList',
            listWhere,
            {
                order: [['createdWhen', listDirection]],
                limit: Math.min(reqParams.maxSpaceCount ?? 10, 50),
            },
        )
        for (const list of lists) {
            result.personalSpaces.push({
                type: 'personal-space',
                createdWhen: list.createdWhen,
                updatedWhen: list.updatedWhen,
                personalSpaceId: list.id as string,
                title: list.name,
            })
        }
        return success(result)
    } else {
        return { error: 'invalid-endpoint', endpoint: (request as any).path }
    }
}

function getWhereRangeField(params: {
    fromWhen: number | null | undefined
    toWhen: number | null | undefined
}) {
    const whereField: any = {}
    if (params.fromWhen) {
        whereField['$gte'] = params.fromWhen
    }
    if (params.toWhen) {
        whereField['$lt'] = params.toWhen
    }
    return whereField
}

type FindMultiObjectsOptions = {
    order?: Array<[field: string, dir: SortDirection]>
    limit?: number
}
type SortDirection = 'asc' | 'desc'
type FindObjectsWhere = {
    [key: string]: any
}
class ApiStorageUtils {
    readCount = 0
    writeCount = 0

    constructor(
        public options: {
            storageManager: StorageManager
            downloadUtils: DownloadStorageUtils
        },
    ) {}

    findSingleSharedObject = async (
        collection: string,
        where: FindObjectsWhere,
        options?: {
            order?: Array<[field: string, dir: SortDirection]>
        },
    ) => {
        this.readCount += 1
        return this.options.storageManager.operation(
            'findObject',
            collection,
            where,
            options,
        )
    }

    findMultiSharedObjects = async (
        collection: string,
        where: FindObjectsWhere,
        options?: FindMultiObjectsOptions,
    ) => {
        const result = await this.options.storageManager.operation(
            'findObjects',
            collection,
            where,
            options,
        )
        this.readCount += result.length + 1
        return result
    }

    chuckedFindMultiSharedObjects = async (params: {
        collection: string
        where?: FindObjectsWhere
        in: { key: string; values: Array<string | number> }
    }) => {
        const where = params.where ?? {}
        const objects = []
        await Promise.all(
            chunk(params.in.values, 10).map(async (valueChunk) => {
                objects.push(
                    ...(await this.findMultiSharedObjects(params.collection, {
                        ...where,
                        [params.in.key]: { $in: valueChunk },
                    })),
                )
            }),
        )
        return objects
    }

    findMultiPersonalObjects = async (
        collection: string,
        where: FindObjectsWhere,
        options?: FindMultiObjectsOptions,
    ) => {
        const result = await this.options.downloadUtils.findMany(
            collection,
            where,
            options,
        )
        this.readCount += result.length + 1
        return result
    }

    chuckedFindMultiPersonalObjects = async (params: {
        collection: string
        where?: FindObjectsWhere
        in: { key: string; values: Array<string | number> }
    }) => {
        const where = params.where ?? {}
        const objects = []
        await Promise.all(
            chunk(params.in.values, 10).map(async (valueChunk) => {
                objects.push(
                    ...(await this.findMultiPersonalObjects(params.collection, {
                        ...where,
                        [params.in.key]: { $in: valueChunk },
                    })),
                )
            }),
        )
        return objects
    }
}
