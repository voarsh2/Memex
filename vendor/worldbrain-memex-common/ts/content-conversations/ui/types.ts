import type {
    SharedAnnotationReference,
    SharedListReference,
} from '../../content-sharing/types'
import type { UserReference, User } from '../../web-interface/types/users'
import type {
    ConversationReply,
    ConversationThread,
} from '../../web-interface/types/storex-generated/content-conversations'
import type { ConversationReplyReference } from '../types'
import type { UITaskState } from '../../main-ui/types'
import type { UIEventHandler } from '../../main-ui/classes/logic'
import type { AutoPk } from '../../storage/types'

export interface AnnotationConversationEvent {
    initiateNewReplyToAnnotation: {
        annotationReference: SharedAnnotationReference
        sharedListReference: SharedListReference | null
        conversationId?: string
    }
    editNewReplyToAnnotation: {
        annotationReference: SharedAnnotationReference
        sharedListReference: SharedListReference | null
        conversationId?: string
        content: string
    }
    cancelNewReplyToAnnotation: {
        annotationReference: SharedAnnotationReference
        sharedListReference: SharedListReference | null
        conversationId?: string
    }
    confirmNewReplyToAnnotation: {
        annotationReference: SharedAnnotationReference
        sharedListReference: SharedListReference | null
        conversationId?: string
    }
    setReplyToAnnotationEditing: {
        replyReference: ConversationReplyReference
        isEditing: boolean
    }
    setReplyToAnnotationDeleting: {
        replyReference: ConversationReplyReference
        isDeleting: boolean
    }
    setReplyToAnnotationHovering: {
        replyReference: ConversationReplyReference
        isHovering: boolean
    }
    editReplyToAnnotation: {
        replyReference: ConversationReplyReference
        replyText: string
    }
    confirmDeleteReplyToAnnotation: {
        replyReference: ConversationReplyReference
        annotationReference: SharedAnnotationReference
        sharedListReference: SharedListReference
    }
    confirmEditReplyToAnnotation: {
        replyReference: ConversationReplyReference
        annotationReference: SharedAnnotationReference
        sharedListReference: SharedListReference
    }
    toggleAnnotationReplies: {
        annotationReference: SharedAnnotationReference
        sharedListReference: SharedListReference | null
        skipNullListLookup?: boolean
        conversationId?: string
    }
    initiateNewReplyToPage: {
        pageReplyId: string
    }
    editNewReplyToPage: {
        pageReplyId: string
        content: string
    }
    cancelNewReplyToPage: {
        pageReplyId: string
    }
    confirmNewReplyToPage: {
        pageReplyId: string
        normalizedPageUrl: string
        pageCreatorReference: UserReference
        sharedListReference: SharedListReference | null
    }
}

export type AnnotationConversationsHandlers = {
    [EventName in keyof AnnotationConversationEvent]: UIEventHandler<
        AnnotationConversationsState,
        AnnotationConversationEvent,
        EventName
    >
}

export type AnnotationConversationSignal =
    | { type: 'auth-requested' }
    | { type: 'reply-submitting' }
    | { type: 'new-note-submitting' }

export interface AnnotationConversationsState {
    conversations: AnnotationConversationStates
    newPageReplies: {
        [pageReplyId: string]: NewReplyState
    }
    replyEditStates: {
        [replyId: string]: {
            text: string
            isEditing: boolean
            editState: UITaskState
        }
    }
    replyHoverStates: {
        [replyId: string]: {
            isHovering: boolean
        }
    }
    replyDeleteStates: {
        [replyId: string]: {
            /** Denotes whether the reply is in "confirm delete?" mode. */
            isDeleting: boolean
            deleteState: UITaskState
        }
    }
}

export type AnnotationConversationStates = {
    [conversationId: string]: AnnotationConversationState
}

export interface AnnotationConversationState {
    expanded: boolean
    loadState: UITaskState
    newReply: NewReplyState
    thread?: ConversationThread
    hasThreadLoadLoadState?: UITaskState
    replies: Array<AnnotationConversationReply>
}

export interface AnnotationConversationReply {
    reference: ConversationReplyReference
    reply: ConversationReply
    user?: Pick<User, 'displayName'> | null
    userReference?: UserReference
}

export interface NewReplyState {
    saveState: UITaskState
    editing: boolean
    content: string
    showReplyError: boolean
}

export type ConversationIdBuilder = (
    baseId: AutoPk,
    sharedListReference: SharedListReference | null,
) => string
