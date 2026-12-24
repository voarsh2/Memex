import type { ConversationReplyReference } from '../types'
import type { CreateConversationReplyParams } from '../storage/types'
import type { SharedAnnotationReference } from '../../content-sharing/types'

type ReplyResult<T = {}> =
    | ({ status: 'success' } & T)
    | { status: 'failure'; error?: Error }
    | { status: 'not-authenticated' }

export type CreateReplyResult = ReplyResult<{
    replyReference: ConversationReplyReference
}>
export type EditReplyResult = CreateReplyResult
export type DeleteReplyResult = ReplyResult

export interface ContentConversationsServiceInterface {
    submitReply: (
        params: Omit<CreateConversationReplyParams, 'userReference'>,
    ) => Promise<CreateReplyResult>
    deleteReply: (params: {
        replyReference: ConversationReplyReference
        annotationReference: SharedAnnotationReference
    }) => Promise<DeleteReplyResult>
    editReply: (params: {
        replyReference: ConversationReplyReference
        annotationReference: SharedAnnotationReference
        content: string
    }) => Promise<EditReplyResult>
}
