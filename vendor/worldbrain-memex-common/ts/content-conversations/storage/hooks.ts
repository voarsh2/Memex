import { AutoPk } from "../../storage/types";
import { StorageHooks } from "../../storage/hooks/types";
import { ConversationReplyReference, ConversationThreadReference } from "../types";
import { SharedAnnotationReference } from "../../content-sharing/types";
import { ConversationReply } from "../../web-interface/types/storex-generated/content-conversations";

export const CONTENT_CONVERSATIONS_HOOKS: StorageHooks = {
    processReplyCreation: {
        collection: 'conversationReply',
        operation: 'create',
        userField: 'user',
        numberOfGroups: 1,
        function: async context => {
            try {
                const replyReference: ConversationReplyReference = { type: 'conversation-reply-reference', id: context.objectId }
                const reply: ConversationReply & {
                    conversationThread: AutoPk,
                    sharedAnnotation: AutoPk,
                    sharedList: AutoPk,
                } = await context.getObject()
                const threadReference: ConversationThreadReference = { type: 'conversation-thread-reference', id: reply.conversationThread }
                const annotationReference: SharedAnnotationReference = { type: 'shared-annotation-reference', id: reply.sharedAnnotation }
                await context.services.activityStreams.addActivity({
                    entityType: 'conversationThread',
                    entity: threadReference,
                    activityType: 'conversationReply',
                    activity: {
                        annotationReference,
                        replyReference,
                    },
                    follow: { home: true },
                })

                const annotation = await context.storageManager.operation('findObject', 'sharedAnnotation', {
                    id: reply.sharedAnnotation,
                })
                const sharedListEntry = annotation && await context.storageManager.operation('findObject', 'sharedListEntry', {
                    sharedList: reply.sharedList,
                    normalizedUrl: annotation.normalizedPageUrl,
                })
                if (sharedListEntry) {
                    await context.services.activityStreams.followEntity({
                        entityType: 'sharedListEntry',
                        entity: { type: 'shared-list-entry-reference', id: sharedListEntry.id },
                        feeds: { home: true }
                    })
                }
            } catch (err) {
                console.error(err)
            }
        }
    }
}
