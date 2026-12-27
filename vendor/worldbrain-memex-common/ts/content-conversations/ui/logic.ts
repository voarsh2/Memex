import fromPairs from 'lodash/fromPairs'
import {
    getInitialNewReplyState,
    getInitialAnnotationConversationState,
} from './utils'
import { executeUITask } from '../../main-ui/classes/logic'
import type ContentConversationStorage from '../storage'
import type ContentSharingStorage from '../../content-sharing/storage'
import type {
    AnnotationConversationsState,
    AnnotationConversationEvent,
    AnnotationConversationsHandlers,
    AnnotationConversationSignal,
    AnnotationConversationState,
    ConversationIdBuilder,
} from './types'
import type { UILogic } from '../../main-ui/classes/logic'
import type { UserReference, User } from '../../web-interface/types/users'
import type {
    SharedAnnotationReference,
    SharedAnnotation,
    SharedListReference,
    SharedAnnotationListEntryReference,
    SharedAnnotationListEntry,
} from '../../content-sharing/types'
import type { ContentConversationsServiceInterface } from '../service/types'
import sanitizeHTMLhelper from '../../utils/sanitize-html-helper'
import { processCommentForImageUpload } from '../../annotations/processCommentForImageUpload'
import { ImageSupportInterface } from '../../image-support/types'
import type { PreparedAnnotationReply, PreparedThread } from '../storage/types'
import { CreationInfoProps } from '../../common-ui/components/creation-info'

const defaultConversationIdBuilder: ConversationIdBuilder = (baseId) =>
    baseId.toString()

export function annotationConversationInitialState(): AnnotationConversationsState {
    return {
        replyDeleteStates: {},
        replyHoverStates: {},
        replyEditStates: {},
        newPageReplies: {},
        conversations: {},
    }
}

export function intializeNewPageReplies(
    logic: UILogic<AnnotationConversationsState, AnnotationConversationEvent>,
    dependencies: {
        normalizedPageUrls: string[]
        imageSupport: ImageSupportInterface
    },
) {
    logic.emitMutation({
        newPageReplies: Object.fromEntries(
            [...dependencies.normalizedPageUrls].map((normalizedPageUrl) => [
                normalizedPageUrl,
                { $set: getInitialNewReplyState() },
            ]),
        ),
    })
}

export async function detectAnnotationConversationThreads(
    logic: UILogic<AnnotationConversationsState, AnnotationConversationEvent>,
    dependencies: {
        threads?: PreparedThread[]
        getThreadsForAnnotations: ContentConversationStorage['getThreadsForAnnotations']
        annotationReferences: SharedAnnotationReference[]
        sharedListReference: SharedListReference | null
        buildConversationId?: ConversationIdBuilder
        imageSupport: ImageSupportInterface
    },
) {
    const threads =
        dependencies.threads ??
        (await dependencies.getThreadsForAnnotations({
            annotationReferences: dependencies.annotationReferences,
            sharedListReference: dependencies.sharedListReference,
        }))
    const buildConversationId =
        dependencies.buildConversationId ?? defaultConversationIdBuilder

    logic.emitMutation({
        conversations: Object.fromEntries([
            ...dependencies.annotationReferences.map((ref) => [
                buildConversationId(ref.id, dependencies.sharedListReference),
                {
                    $apply: (previousState: AnnotationConversationsState) => ({
                        ...(previousState ??
                            getInitialAnnotationConversationState()),
                        hasThreadLoadLoadState: 'success',
                    }),
                },
            ]),
            ...threads.map((threadData) => [
                buildConversationId(
                    threadData.sharedAnnotation.id,
                    dependencies.sharedListReference,
                ),
                {
                    $apply: (previousState: AnnotationConversationState) => ({
                        ...(previousState ??
                            getInitialAnnotationConversationState()),
                        thread: threadData.thread,
                        hasThreadLoadLoadState: 'success',
                    }),
                },
            ]),
        ]),
    })
}

export function annotationConversationEventHandlers<
    State extends AnnotationConversationsState
>(
    logic: UILogic<AnnotationConversationsState, AnnotationConversationEvent>,
    dependencies: {
        createAnnotations?: ContentSharingStorage['createAnnotations']
        submitNewReply: ContentConversationsServiceInterface['submitReply']
        deleteReply: ContentConversationsServiceInterface['deleteReply']
        editReply: ContentConversationsServiceInterface['editReply']
        getRepliesByAnnotation: ContentConversationStorage['getRepliesByAnnotation']
        getSharedAnnotationLinkID: ContentSharingStorage['getSharedAnnotationLinkID']
        getCurrentUser(): Promise<(User & { reference: UserReference }) | null>
        loadUserByReference(reference: UserReference): Promise<User | null>
        isAuthorizedToConverse(): Promise<boolean>
        selectAnnotationData(
            state: State,
            reference: SharedAnnotationReference,
        ): {
            pageCreatorReference: UserReference
            normalizedPageUrl: string
        } | null
        onNewAnnotationCreate?(
            pageReplyId: string,
            annotation: SharedAnnotation & {
                reference: SharedAnnotationReference
                creator: UserReference
                linkId: string
            },
            annotationListEntry?: SharedAnnotationListEntry & {
                reference: SharedAnnotationListEntryReference
                sharedList: SharedListReference
            },
        ): void
        buildConversationId?: ConversationIdBuilder
        imageSupport: ImageSupportInterface
    },
): AnnotationConversationsHandlers {
    const buildConversationId =
        dependencies.buildConversationId ?? defaultConversationIdBuilder
    return {
        toggleAnnotationReplies: async ({ event, previousState }) => {
            const annotationId = dependencies.getSharedAnnotationLinkID(
                event.annotationReference,
            )
            const conversationId = buildConversationId(
                event.conversationId ?? annotationId,
                event.sharedListReference,
            )
            const conversation = previousState.conversations[conversationId]

            const user = await dependencies.getCurrentUser()

            logic.emitMutation({
                conversations: {
                    [conversationId]: {
                        expanded: { $set: !conversation.expanded },
                        newReply: {
                            $set: { ...conversation.newReply, editing: !!user },
                        },
                    },
                },
            })
            if (conversation.loadState !== 'pristine') {
                return
            }

            await executeUITask<AnnotationConversationsState>(
                logic,
                (taskState) => ({
                    conversations: {
                        [conversationId]: { loadState: { $set: taskState } },
                    },
                }),
                async () => {
                    // This query is for compat with older reply data, which don't have an assoc list
                    let nullListReplies: PreparedAnnotationReply[] = []
                    if (
                        event.sharedListReference != null &&
                        !event.skipNullListLookup
                    ) {
                        nullListReplies = await dependencies.getRepliesByAnnotation(
                            {
                                annotationReference: event.annotationReference!,
                                sharedListReference: null,
                            },
                        )
                    }

                    const replies = await dependencies.getRepliesByAnnotation({
                        annotationReference: event.annotationReference!,
                        sharedListReference: event.sharedListReference,
                    })

                    logic.emitMutation({
                        conversations: {
                            [conversationId]: {
                                replies: {
                                    $set: await Promise.all(
                                        [...replies, ...nullListReplies].map(
                                            async (reply) => ({
                                                ...reply,
                                                user: await dependencies.loadUserByReference(
                                                    reply.userReference,
                                                ),
                                            }),
                                        ),
                                    ),
                                },
                            },
                        },
                        replyEditStates: fromPairs(
                            [...replies, ...nullListReplies].map(({ reply, reference }) => [
                                reference.id,
                                {
                                    $set: {
                                        isEditing: false,
                                        editState: 'pristine',
                                        text: reply.content,
                                    },
                                },
                            ]),
                        ) as any,
                        replyDeleteStates: fromPairs(
                            [...replies, ...nullListReplies].map((reply) => [
                                reply.reference.id,
                                {
                                    $set: {
                                        isDeleting: false,
                                        deleteState: 'pristine',
                                    },
                                },
                            ]),
                        ) as any,
                        replyHoverStates: fromPairs(
                            [...replies, ...nullListReplies].map((reply) => [
                                reply.reference.id,
                                { $set: { isHovering: false } },
                            ]),
                        ),
                    })
                },
            )
        },
        initiateNewReplyToAnnotation: async ({ event }) => {
            const user = await dependencies.getCurrentUser()
            if (!user) {
                logic.emitSignal<AnnotationConversationSignal>({
                    type: 'auth-requested',
                })

                if (!(await dependencies.isAuthorizedToConverse())) {
                    return {}
                }
            }

            const annotationId = dependencies.getSharedAnnotationLinkID(
                event.annotationReference,
            )
            const conversationId = buildConversationId(
                event.conversationId ?? annotationId,
                event.sharedListReference,
            )
            return {
                conversations: {
                    [conversationId]: {
                        expanded: { $set: true },
                        newReply: { editing: { $set: true } },
                    },
                },
            }
        },
        editNewReplyToAnnotation: ({ event }) => {
            const annotationId = dependencies.getSharedAnnotationLinkID(
                event.annotationReference,
            )
            const conversationId = buildConversationId(
                event.conversationId ?? annotationId,
                event.sharedListReference,
            )
            return {
                conversations: {
                    [conversationId]: {
                        newReply: { content: { $set: event.content } },
                    },
                },
            }
        },
        cancelNewReplyToAnnotation: ({ event }) => {
            const annotationId = dependencies.getSharedAnnotationLinkID(
                event.annotationReference,
            )
            const conversationId = buildConversationId(
                event.conversationId ?? annotationId,
                event.sharedListReference,
            )
            return {
                conversations: {
                    [conversationId]: {
                        newReply: {
                            editing: { $set: false },
                            content: { $set: '' },
                        },
                    },
                },
            }
        },
        confirmNewReplyToAnnotation: async ({ event, previousState }) => {
            const annotationId = dependencies.getSharedAnnotationLinkID(
                event.annotationReference,
            )
            const conversationId = buildConversationId(
                event.conversationId ?? annotationId,
                event.sharedListReference,
            )
            const annotationData = dependencies.selectAnnotationData(
                previousState as any,
                event.annotationReference,
            )
            const conversation = previousState.conversations[conversationId]
            const user = await dependencies.getCurrentUser()
            if (!annotationData) {
                throw new Error(`Could not find annotation to sumbit reply to`)
            }
            const { pageCreatorReference } = annotationData
            if (!pageCreatorReference) {
                throw new Error(`Could not find annotation to sumbit reply to`)
            }
            if (!conversation) {
                throw new Error(`Could not find annotation to sumbit reply to`)
            }
            if (!user) {
                logic.emitMutation({
                    conversations: {
                        [conversationId]: {
                            newReply: { showReplyError: { $set: true } },
                        },
                    },
                })
                // throw new Error(
                //     `Tried to submit a reply without being authenticated`,
                // )
            }

            const lastReply = conversation.replies.length
                ? conversation.replies[conversation.replies.length - 1]
                : null

            let sanitizedAnnotation

            if (
                conversation.newReply.content &&
                conversation.newReply.content.length > 0
            ) {
                sanitizedAnnotation = sanitizeHTMLhelper(
                    conversation.newReply.content?.trim(),
                )
            }

            let annotationCommentWithImages = sanitizedAnnotation
            if (sanitizedAnnotation) {
                annotationCommentWithImages = processCommentForImageUpload(
                    sanitizedAnnotation,
                    annotationData.normalizedPageUrl,
                    null,
                    dependencies.imageSupport,
                    false,
                )
            }

            await executeUITask<AnnotationConversationsState>(
                logic,
                (taskState) => ({
                    conversations: {
                        [conversationId]: {
                            newReply: { saveState: { $set: taskState } },
                        },
                    },
                }),
                async () => {
                    logic.emitSignal<AnnotationConversationSignal>({
                        type: 'reply-submitting',
                    })
                    const result = await dependencies.submitNewReply({
                        annotationReference: event.annotationReference,
                        normalizedPageUrl: annotationData.normalizedPageUrl,
                        pageCreatorReference,
                        reply: { content: annotationCommentWithImages },
                        previousReplyReference: lastReply?.reference ?? null,
                        sharedListReference: event.sharedListReference,
                    })
                    if (result.status === 'not-authenticated') {
                        return { status: 'pristine' }
                    }
                    if (result.status === 'failure') {
                        return { status: 'error' }
                    }
                    logic.emitMutation({
                        conversations: {
                            [conversationId]: {
                                newReply: { $set: getInitialNewReplyState() },
                                replies: {
                                    $push: [
                                        {
                                            reference: result.replyReference,
                                            userReference: user.reference,
                                            reply: {
                                                createdWhen: Date.now(),
                                                normalizedPageUrl:
                                                    annotationData.normalizedPageUrl,
                                                content: annotationCommentWithImages,
                                            },
                                            user,
                                        },
                                    ],
                                },
                            },
                        },
                        replyEditStates: {
                            [result.replyReference.id]: {
                                $set: {
                                    isEditing: false,
                                    editState: 'pristine',
                                    text: annotationCommentWithImages,
                                } as any,
                            },
                        },
                        replyDeleteStates: {
                            [result.replyReference.id]: {
                                $set: {
                                    isDeleting: false,
                                    deleteState: 'pristine',
                                } as any,
                            },
                        },
                        replyHoverStates: {
                            [result.replyReference.id]: {
                                $set: { isHovering: false },
                            },
                        },
                    })
                },
            )
        },
        initiateNewReplyToPage: async ({ event }) => {
            const user = dependencies.getCurrentUser()
            if (!user) {
                logic.emitSignal<AnnotationConversationSignal>({
                    type: 'auth-requested',
                })

                if (!(await dependencies.isAuthorizedToConverse())) {
                    return {}
                }
            }

            return {
                newPageReplies: {
                    [event.pageReplyId]: {
                        editing: { $set: true },
                    },
                },
            }
        },
        editNewReplyToPage: ({ event }) => ({
            newPageReplies: {
                [event.pageReplyId]: {
                    content: { $set: event.content },
                },
            },
        }),
        cancelNewReplyToPage: ({ event }) => ({
            newPageReplies: {
                [event.pageReplyId]: {
                    $set: getInitialNewReplyState(),
                },
            },
        }),
        confirmNewReplyToPage: async ({ event, previousState }) => {
            const {
                getSharedAnnotationLinkID,
                onNewAnnotationCreate,
                createAnnotations,
                getCurrentUser,
            } = dependencies

            const user = await getCurrentUser()
            if (!user || !createAnnotations) {
                return
            }

            const comment = previousState.newPageReplies[
                event.pageReplyId
            ].content.trim()
            const createdWhen = Date.now()
            const listReferences = event.sharedListReference
                ? [event.sharedListReference]
                : []

            let sanitizedAnnotation

            if (comment && comment.length > 0) {
                sanitizedAnnotation = sanitizeHTMLhelper(comment?.trim())
            }

            let annotationCommentWithImages = sanitizedAnnotation
            if (sanitizedAnnotation) {
                annotationCommentWithImages = await processCommentForImageUpload(
                    sanitizedAnnotation,
                    event.normalizedPageUrl,
                    null,
                    dependencies.imageSupport,
                    false,
                )
            }

            const annotation: SharedAnnotation = {
                normalizedPageUrl: event.normalizedPageUrl,
                uploadedWhen: createdWhen,
                updatedWhen: createdWhen,
                createdWhen,
                comment: annotationCommentWithImages,
            }

            await executeUITask<AnnotationConversationsState>(
                logic,
                (taskState) => ({
                    newPageReplies: {
                        [event.pageReplyId]: {
                            saveState: { $set: taskState },
                        },
                    },
                }),
                async () => {
                    logic.emitSignal<AnnotationConversationSignal>({
                        type: 'new-note-submitting',
                    })
                    const localId = 'dummy'
                    const {
                        sharedAnnotationReferences,
                        sharedAnnotationListEntryReferences,
                    } = await createAnnotations({
                        listReferences,
                        creator: user.reference,
                        annotationsByPage: {
                            [event.normalizedPageUrl]: [
                                { ...annotation, localId },
                            ],
                        },
                    })

                    const annotationReference =
                        sharedAnnotationReferences[localId]

                    const conversationId = buildConversationId(
                        annotationReference.id,
                        event.sharedListReference,
                    )

                    logic.emitMutation({
                        newPageReplies: {
                            [event.pageReplyId]: {
                                $set: getInitialNewReplyState(),
                            },
                        },
                        conversations: {
                            [conversationId]: {
                                $set: {
                                    ...getInitialAnnotationConversationState(),
                                    hasThreadLoadLoadState: 'success',
                                },
                            },
                        },
                    })

                    onNewAnnotationCreate?.(
                        event.pageReplyId,
                        {
                            ...annotation,
                            creator: user.reference,
                            reference: annotationReference,
                            linkId: getSharedAnnotationLinkID(
                                annotationReference,
                            ),
                        },
                        event.sharedListReference && {
                            createdWhen,
                            updatedWhen: createdWhen,
                            uploadedWhen: createdWhen,
                            sharedList: event.sharedListReference,
                            normalizedPageUrl: event.normalizedPageUrl,
                            reference:
                                sharedAnnotationListEntryReferences[localId][0],
                        },
                    )
                },
            )
        },
        setReplyToAnnotationEditing: async ({ event, previousState }) => {
            logic.emitMutation({
                replyEditStates: {
                    [event.replyReference.id]: {
                        isEditing: { $set: event.isEditing },
                    },
                },
            })
        },
        setReplyToAnnotationHovering: async ({ event, previousState }) => {
            logic.emitMutation({
                replyHoverStates: {
                    [event.replyReference.id]: {
                        isHovering: { $set: event.isHovering },
                    },
                },
            })
        },
        setReplyToAnnotationDeleting: async ({ event, previousState }) => {
            logic.emitMutation({
                replyDeleteStates: {
                    [event.replyReference.id]: {
                        isDeleting: { $set: event.isDeleting },
                    },
                },
            })
        },
        editReplyToAnnotation: async ({ event, previousState }) => {
            logic.emitMutation({
                replyEditStates: {
                    [event.replyReference.id]: {
                        text: { $set: event.replyText },
                    },
                },
            })
        },
        confirmEditReplyToAnnotation: async ({ event, previousState }) => {
            const conversationId = buildConversationId(
                event.annotationReference.id,
                event.sharedListReference,
            )
            const replyId = event.replyReference.id
            const replyEditState = previousState.replyEditStates[replyId]
            logic.emitMutation({
                replyEditStates: {
                    [replyId]: { isEditing: { $set: false } },
                },
                conversations: {
                    [conversationId]: {
                        replies: {
                            $apply: (
                                replies: AnnotationConversationState['replies'],
                            ) =>
                                replies.map((replyData) => {
                                    if (replyData.reference.id !== replyId) {
                                        return replyData
                                    }
                                    return {
                                        ...replyData,
                                        reply: {
                                            ...replyData.reply,
                                            content: replyEditState.text,
                                        },
                                    }
                                }),
                        },
                    },
                },
            })

            await executeUITask(
                logic,
                (editState) => ({
                    replyEditStates: {
                        [replyId]: {
                            editState: { $set: editState },
                        },
                    },
                }),
                async () => {
                    const result = await dependencies.editReply({
                        content: replyEditState.text,
                        replyReference: event.replyReference,
                        annotationReference: event.annotationReference,
                    })

                    if (result.status !== 'success') {
                        logic.emitMutation({
                            conversations: {
                                [conversationId]: {
                                    replies: {
                                        $set:
                                            previousState.conversations[
                                                conversationId
                                            ].replies,
                                    },
                                },
                            },
                        })
                    }
                    if (result.status === 'failure') {
                        throw (
                            result.error ??
                            new Error('Reply edit failed to save')
                        )
                    } else if (result.status === 'not-authenticated') {
                        throw new Error(
                            'Reply edit failed due to lack of authorization',
                        )
                    }
                },
            )
        },
        confirmDeleteReplyToAnnotation: async ({ event, previousState }) => {
            const conversationId = buildConversationId(
                event.annotationReference.id,
                event.sharedListReference,
            )
            const replyId = event.replyReference.id
            logic.emitMutation({
                conversations: {
                    [conversationId]: {
                        replies: {
                            $apply: (
                                replies: AnnotationConversationState['replies'],
                            ) =>
                                replies.filter(
                                    (reply) => reply.reference.id !== replyId,
                                ),
                        },
                    },
                },
            })

            await executeUITask(
                logic,
                (deleteState) => ({
                    replyDeleteStates: {
                        [replyId]: {
                            deleteState: { $set: deleteState },
                        },
                    },
                }),
                async () => {
                    const result = await dependencies.deleteReply({
                        replyReference: event.replyReference,
                        annotationReference: event.annotationReference,
                    })

                    if (result.status !== 'success') {
                        logic.emitMutation({
                            conversations: {
                                [conversationId]: {
                                    replies: {
                                        $set:
                                            previousState.conversations[
                                                conversationId
                                            ].replies,
                                    },
                                },
                            },
                        })
                    }
                    if (result.status === 'failure') {
                        throw (
                            result.error ??
                            new Error('Reply delete failed to save')
                        )
                    } else if (result.status === 'not-authenticated') {
                        throw new Error(
                            'Reply delete failed due to lack of authorization',
                        )
                    }
                },
            )

            logic.emitMutation({
                replyEditStates: { $unset: [conversationId] },
                replyHoverStates: { $unset: [conversationId] },
                replyDeleteStates: { $unset: [conversationId] },
            })
        },
    }
}

export function hasUnsavedConversationEdits(
    state: AnnotationConversationsState,
): boolean {
    const editingAnyReplies = Object.values(state.replyEditStates).reduce(
        (prev, curr) => prev || curr.isEditing || curr.editState === 'running',
        false,
    )
    const writingNewReply = Object.values(state.conversations).reduce(
        (prev, curr) =>
            prev ||
            curr.newReply.content.length > 0 ||
            curr.newReply.saveState === 'running',
        false,
    )
    const writingNewNote = Object.values(state.newPageReplies).reduce(
        (prev, curr) =>
            prev || curr.content.length > 0 || curr.saveState === 'running',
        false,
    )
    return editingAnyReplies || writingNewReply || writingNewNote
}
