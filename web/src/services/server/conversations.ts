import type ContentConversationStorage from '../../features/content-conversations/storage'
import {
    createdReply,
    shownReply,
} from '@worldbrain/memex-common/ts/sync-server/records-shown'
import type { ServerLibrary } from './library'

/** Keeps replies on the server, in place of the in-browser storage */
export class ServerReplyStorage {
    constructor(private library: ServerLibrary) {}

    createReply: ContentConversationStorage['createReply'] = async (params) => {
        const id = await this.library.addReply(
            `${params.annotationReference.id}`,
            params.reply.content.trim(),
            params.sharedListReference
                ? `${params.sharedListReference.id}`
                : undefined,
        )
        return createdReply(id, params.annotationReference.id)
    }

    getReply: ContentConversationStorage['getReply'] = async (params) => {
        const replies = await this.library.replies([
            `${params.annotationReference.id}`,
        ])
        const reply = replies.find((r) => r.id === params.replyReference.id)
        return reply ? shownReply(reply) : null
    }

    editReply: ContentConversationStorage['editReply'] = async (params) => {
        await this.library.editReply(
            `${params.replyReference.id}`,
            params.content,
        )
    }

    deleteReply: ContentConversationStorage['deleteReply'] = async (params) => {
        await this.library.deleteReply(`${params.replyReference.id}`)
    }
}
