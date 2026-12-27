/**
 * Replies kept on one's own Supabase, behind the storage interface the reply
 * screens already use. Notes are named by their shared IDs.
 */
import type ContentConversationStorage from '../content-conversations/storage'
import type { SupabaseAuthService } from './auth'
import { createdReply, shownReply, threadRef } from './records-shown'

type Methods = Pick<
    ContentConversationStorage,
    | 'getRepliesByAnnotation'
    | 'getThreadsForAnnotations'
    | 'getOrCreateThread'
    | 'createReply'
    | 'getReply'
    | 'editReply'
    | 'deleteReply'
>

/** To put in place of those which keep replies in the browser */
export function serverConversationMethods(
    auth: Pick<SupabaseAuthService, 'getAccess' | 'requireAccess'>,
): Methods {
    /** Every reply to a note, in whichever list it was written */
    const allReplies = async (noteId: string) => {
        // Without a server, or signed out, there are none to show
        const signedIn = await auth.getAccess()
        if (!signedIn) {
            return []
        }
        const found = await signedIn.client.sharedNote(noteId, signedIn.token)
        return found
            ? found.replies.map((reply) => ({
                  listId: reply.listId,
                  prepared: shownReply({
                      ...reply,
                      noteId,
                      pageUrl: found.note.normalizedPageUrl,
                      createdWhen: Date.parse(reply.createdAt),
                  }),
              }))
            : []
    }

    // The sidebar asks for those written outside any list, and then for those
    // written in the one it shows
    const getRepliesByAnnotation: Methods['getRepliesByAnnotation'] = async (
        params,
    ) => {
        const listId = params.sharedListReference
            ? `${params.sharedListReference.id}`
            : null
        return (await allReplies(`${params.annotationReference.id}`))
            .filter((reply) => reply.listId === listId)
            .map((reply) => reply.prepared)
    }

    const getThreadsForAnnotations: Methods['getThreadsForAnnotations'] =
        async (params) => {
            const threads = await Promise.all(
                params.annotationReferences.map(async (annotationReference) => {
                    const replies = await allReplies(
                        `${annotationReference.id}`,
                    )
                    const last = replies[replies.length - 1]?.prepared
                    return (
                        last && {
                            thread: {
                                updatedWhen: last.reply.createdWhen,
                                normalizedPageUrl: last.reply.normalizedPageUrl,
                            },
                            sharedAnnotation: annotationReference,
                            sharedList: params.sharedListReference,
                        }
                    )
                }),
            )
            return threads.filter(Boolean)
        }

    const getOrCreateThread: Methods['getOrCreateThread'] = async (params) => ({
        reference: threadRef(params.annotationReference.id),
        updatedWhen: Date.now(),
        normalizedPageUrl: params.normalizedPageUrl,
    })

    const createReply: Methods['createReply'] = async (params) => {
        const { client, token } = await auth.requireAccess()
        const id = await client.addReply(token, {
            noteId: `${params.annotationReference.id}`,
            content: params.reply.content.trim(),
            listId: params.sharedListReference
                ? `${params.sharedListReference.id}`
                : null,
        })
        return createdReply(id, params.annotationReference.id)
    }

    const getReply: Methods['getReply'] = async (params) => {
        const replies = await allReplies(`${params.annotationReference.id}`)
        return (
            replies.find(
                (r) => r.prepared.reference.id === params.replyReference.id,
            )?.prepared ?? null
        )
    }

    const editReply: Methods['editReply'] = async (params) => {
        const { client, token } = await auth.requireAccess()
        await client.editReply(
            token,
            `${params.replyReference.id}`,
            params.content,
        )
    }

    const deleteReply: Methods['deleteReply'] = async (params) => {
        const { client, token } = await auth.requireAccess()
        await client.deleteReply(token, `${params.replyReference.id}`)
    }

    return {
        getRepliesByAnnotation,
        getThreadsForAnnotations,
        getOrCreateThread,
        createReply,
        getReply,
        editReply,
        deleteReply,
    }
}
