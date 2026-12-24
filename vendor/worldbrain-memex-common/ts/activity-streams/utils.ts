import {
    ActivityStream,
    ActivityRequest,
    EntitityActivities,
    ActivityResult,
    ConversationReplyActivity,
    ListEntryActivity,
    AnnotationListEntryActivity,
} from './types'
import ContentConversationStorage from '../content-conversations/storage'
import ContentSharingStorage from '../content-sharing/storage'
import UserStorage from '../user-management/storage'
import { UserReference } from '../web-interface/types/users'
import omit from 'lodash/omit'
import { isMemexPageAPdf } from '../page-indexing/utils'

export class UnseenActivityTracker {
    _user: UserReference | null = null

    constructor(
        private options: {
            getLatestActivityTimestamp(): Promise<number | null>
            getHomeFeedTimestamp(user: UserReference): Promise<number | null>
        },
    ) {}

    needsUpdate(newUser: UserReference | null) {
        return !(this._user?.id === newUser?.id)
    }

    async update(
        newUser: UserReference | null,
    ): Promise<{ hasUnseen: boolean }> {
        if (!newUser) {
            delete this._user
            return { hasUnseen: false }
        }
        this._user = newUser

        const [latestActivityTimestamp, homeFeedTimestamp] = await Promise.all([
            this.options.getLatestActivityTimestamp(),
            this.options.getHomeFeedTimestamp(newUser),
        ])

        return {
            hasUnseen: hasUnseenActivities({
                latestActivityTimestamp,
                homeFeedTimestamp,
            }),
        }
    }
}

export function hasUnseenActivities(params: {
    latestActivityTimestamp: number | null
    homeFeedTimestamp: number | null
}) {
    if (!params.latestActivityTimestamp) {
        return false
    }
    if (!params.homeFeedTimestamp) {
        return true
    }
    return params.latestActivityTimestamp > params.homeFeedTimestamp
}

export async function concretizeActivity<
    EntityType extends keyof ActivityStream,
    ActivityType extends keyof EntitityActivities<EntityType>
>(
    params: {
        storage: {
            contentSharing: Pick<
                ContentSharingStorage,
                | 'getAnnotation'
                | 'getPageInfoByCreatorAndUrl'
                | 'getListEntryByReference'
                | 'getListByReference'
                | 'getListEntryByListAndUrl'
                | 'getContentLocatorsByUrl'
                | 'getAnnotationEntryByReference'
            >
            contentConversations: Pick<ContentConversationStorage, 'getReply'>
            users: Pick<UserStorage, 'getUser'>
        }
        entityType: EntityType
        entity: ActivityStream[EntityType]['entity']
    } & ActivityRequest<EntityType, ActivityType>,
): Promise<ActivityResult<EntityType, ActivityType>> {
    const { contentSharing } = params.storage

    if (
        params.entityType === 'conversationThread' &&
        params.activityType === 'conversationReply'
    ) {
        const activityRequest = params.activity as ConversationReplyActivity['request']
        const replyData = await params.storage.contentConversations.getReply({
            annotationReference: activityRequest.annotationReference,
            replyReference: activityRequest.replyReference,
        })
        if (!replyData) {
            throw new Error(
                `Could not concrectize annotation reply activity: reply not found`,
            )
        }
        const annotation = await contentSharing.getAnnotation({
            reference: replyData.sharedAnnotation,
        })
        if (!annotation) {
            throw new Error(
                `Could not concrectize annotation reply activity: annotation not found`,
            )
        }
        const list =
            replyData.sharedList &&
            (await contentSharing.getListByReference(replyData.sharedList))
        if (replyData.sharedList && !list) {
            throw new Error(
                `Could not concretize annotation reply activity: list not found`,
            )
        }
        const listEntry =
            list &&
            (await contentSharing.getListEntryByListAndUrl({
                listReference: list.reference,
                normalizedPageUrl: replyData.reply.normalizedPageUrl,
            }))
        if (replyData.sharedList && !listEntry) {
            throw new Error(
                `Could not concretize annotation reply activity: list entry not found`,
            )
        }
        const retrievedPageInfo = await contentSharing.getPageInfoByCreatorAndUrl(
            {
                normalizedUrl: replyData.reply.normalizedPageUrl,
                creatorReference:
                    listEntry?.creator ?? annotation.creatorReference,
            },
        )
        if (!retrievedPageInfo?.pageInfo) {
            throw new Error(
                `Could not concrectize annotation reply activity: page info not found`,
            )
        }
        const { pageInfo, reference: pageInfoReference } = retrievedPageInfo

        // TODO: This is simply using the underlying locator-resolved URL for PDFs (sourceUrl is the same for normal pages).
        //  It was be nicer to not overwrite one field with the other and differentiate usage in the views/wherever they're used
        pageInfo.originalUrl = pageInfo.sourceUrl

        const [annotationCreator, replyCreator] = await Promise.all([
            params.storage.users.getUser(annotation.creatorReference),
            params.storage.users.getUser(replyData.userReference),
        ])

        const activity: ConversationReplyActivity['result'] = {
            normalizedPageUrl: replyData.reply.normalizedPageUrl,
            listEntryId: listEntry?.reference?.id,
            pageInfo: {
                reference: pageInfoReference,
                ...pageInfo,
            },
            replyCreator: {
                reference: replyData.userReference,
                ...replyCreator,
            },
            reply: {
                previousReplyReference: replyData.previousReply,
                reference: activityRequest.replyReference,
                ...replyData.reply,
            },
            annotationCreator: {
                reference: annotation.creatorReference,
                ...annotationCreator,
            },
            annotation: {
                reference: replyData.sharedAnnotation,
                ...omit(annotation.annotation, 'selector'),
            },
            sharedList: list && {
                reference: list.reference,
                title: list.title,
            },
        }
        return {
            activity,
        } as ActivityResult<EntityType, ActivityType>
    } else if (
        params.entityType === 'sharedList' &&
        params.activityType === 'sharedListEntry'
    ) {
        const activityRequest = params.activity as ListEntryActivity['request']
        const listEntry = await contentSharing.getListEntryByReference(
            activityRequest.entryReference,
        )
        if (!listEntry) {
            throw new Error(
                `Could not concretize list entry activity: list entry not found`,
            )
        }
        const list = await contentSharing.getListByReference(
            listEntry.sharedList,
        )
        if (!list) {
            throw new Error(
                `Could not concretize list entry activity: list not found`,
            )
        }

        // Resolve the original URL if page is PDF
        if (isMemexPageAPdf({ url: listEntry.normalizedUrl })) {
            const { locators } = await contentSharing.getContentLocatorsByUrl({
                normalizedUrl: listEntry.normalizedUrl,
                listReference: listEntry.sharedList,
            })
            if (locators.length > 0) {
                listEntry.originalUrl = locators[0].originalUrl
            }
        }

        const entryCreatorReference = listEntry.creator
        const listCreatorReference = list.creator

        const [entryCreator, listCreator] = await Promise.all([
            params.storage.users.getUser(entryCreatorReference),
            params.storage.users.getUser(listCreatorReference),
        ])
        if (!entryCreator) {
            throw new Error(
                `Could not concretize list entry activity: list entry creator not found`,
            )
        }
        if (!listCreator) {
            throw new Error(
                `Could not concretize list entry activity: list creator not found`,
            )
        }

        delete listEntry.creator
        delete listEntry.sharedList
        delete list.creator

        const activity: ListEntryActivity['result'] = {
            entry: listEntry,
            entryCreator: {
                reference: entryCreatorReference,
                ...entryCreator,
            },
            list,
            listCreator: {
                reference: listCreatorReference,
                ...listCreator,
            },
        }
        return { activity } as ActivityResult<EntityType, ActivityType>
    } else if (
        params.entityType === 'sharedListEntry' &&
        params.activityType === 'annotationListEntry'
    ) {
        const activityRequest = params.activity as AnnotationListEntryActivity['request']
        const annotationEntry = await contentSharing.getAnnotationEntryByReference(
            activityRequest.annotationEntryReference,
        )
        if (!annotationEntry) {
            throw new Error(
                `Could not concretize annotation list entry activity: annotation list entry not found`,
            )
        }
        const [
            list,
            listEntry,
            { annotation },
            annotationCreator,
        ] = await Promise.all([
            contentSharing.getListByReference(annotationEntry.sharedList),
            contentSharing.getListEntryByListAndUrl({
                listReference: annotationEntry.sharedList,
                normalizedPageUrl: annotationEntry.normalizedPageUrl,
            }),
            contentSharing.getAnnotation({
                reference: annotationEntry.sharedAnnotation,
            }),
            params.storage.users.getUser(annotationEntry.creator),
        ])

        const annotationCreatorReference = annotationEntry.creator
        delete annotationEntry.creator
        delete annotationEntry.sharedList
        const annotationReference = annotationEntry.sharedAnnotation
        delete annotationEntry.sharedAnnotation
        const listCreatorReference = list.creator
        delete list.creator

        if (!list) {
            throw new Error(
                `Could not concretize annotation list entry activity: list belonging to annotation entry not found`,
            )
        }
        if (!annotation) {
            throw new Error(
                `Could not concretize annotation list entry activity: annotation belonging to annotation entry not found`,
            )
        }
        if (!annotationCreator) {
            throw new Error(
                `Could not concretize annotation list entry activity: annotation creator belonging to annotation entry not found`,
            )
        }
        const [listCreator, listEntryCreator] = await Promise.all([
            params.storage.users.getUser(listCreatorReference),
            params.storage.users.getUser(listEntry.creator),
        ])
        if (!listCreator) {
            throw new Error(
                `Could not concretize annotation list entry activity: list creator belonging to annotation entry not found`,
            )
        }
        if (!listEntryCreator) {
            throw new Error(
                `Could not concretize annotation list entry activity: list entry creator belonging to annotation entry not found`,
            )
        }
        const retrievedPageInfo = await contentSharing.getPageInfoByCreatorAndUrl(
            {
                normalizedUrl: annotation.normalizedPageUrl,
                creatorReference: listEntry.creator,
            },
        )
        if (!retrievedPageInfo?.pageInfo) {
            throw new Error(
                `Could not concrectize annotation reply activity: page info not found`,
            )
        }
        const { pageInfo, reference: pageInfoReference } = retrievedPageInfo

        const activity: AnnotationListEntryActivity['result'] = {
            list,
            listCreator: {
                reference: listCreatorReference,
                ...listCreator,
            },
            listEntryCreator: {
                reference: listEntry.creator,
                ...listEntryCreator,
            },
            annotation: {
                reference: annotationReference,
                ...annotation,
            },
            annotationCreator: {
                reference: annotationCreatorReference,
                ...annotationCreator,
            },
            pageInfo: {
                reference: pageInfoReference,
                ...pageInfo,
            },
        }
        return { activity } as ActivityResult<EntityType, ActivityType>
    }

    throw new Error(
        `Tried to concretize unknown activity: ${params.entityType}, ${String(
            params.activityType,
        )}`,
    )
}
