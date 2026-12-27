import { Services } from '../../../services/types'
import type { ServerLibrary } from '../../../services/server/library'
import ContentConversationStorage from '../storage'
import ContentSharingStorage from '../../content-sharing/storage'
import {
    SharedAnnotationReference,
    SharedListReference,
} from '@worldbrain/memex-common/ts/content-sharing/types'

export * from '@worldbrain/memex-common/ts/content-conversations/ui/logic'

/** Saves new notes to the server, in place of the in-browser storage */
const serverNotes = (
    library: ServerLibrary,
): ContentSharingStorage['createAnnotations'] => async (params) => {
    const sharedAnnotationReferences: any = {}
    const sharedAnnotationListEntryReferences: any = {}
    const spaceId = params.listReferences[0]?.id
    for (const [pageUrl, annotations] of Object.entries(
        params.annotationsByPage,
    )) {
        for (const annotation of annotations) {
            const id = await library.addNote(
                pageUrl,
                annotation.comment ?? '',
                spaceId == null ? undefined : `${spaceId}`,
            )
            sharedAnnotationReferences[annotation.localId] = {
                type: 'shared-annotation-reference',
                id,
            }
            sharedAnnotationListEntryReferences[annotation.localId] = [
                {
                    type: 'shared-annotation-list-entry-reference',
                    id: `entry-${id}`,
                },
            ]
        }
    }
    return { sharedAnnotationReferences, sharedAnnotationListEntryReferences }
}

export const setupConversationLogicDeps = ({
    services,
    storage,
}: {
    services: Pick<
        Services,
        'auth' | 'contentConversations' | 'contentSharing' | 'library'
    >
    storage: {
        contentSharing: Pick<
            ContentSharingStorage,
            'getSharedAnnotationLinkID' | 'createAnnotations'
        >
        contentConversations: Pick<
            ContentConversationStorage,
            'getThreadsForAnnotations' | 'getOrCreateThread'
        >
    }
}) => ({
    submitNewReply: services.contentConversations.submitReply.bind(
        services.contentConversations,
    ),
    deleteReply: services.contentConversations.deleteReply.bind(
        services.contentConversations,
    ),
    editReply: services.contentConversations.editReply.bind(
        services.contentConversations,
    ),
    createAnnotations: services.library
        ? serverNotes(services.library)
        : storage.contentSharing.createAnnotations.bind(storage.contentSharing),
    getSharedAnnotationLinkID: storage.contentSharing.getSharedAnnotationLinkID.bind(
        storage.contentSharing,
    ),
    getRepliesByAnnotation: async (params: {
        annotationReference: SharedAnnotationReference
        sharedListReference: SharedListReference | null
    }) => {
        const result = await services.contentSharing.backend.loadAnnotationReplies(
            {
                listId: params.sharedListReference?.id ?? null,
                annotationId: params.annotationReference.id,
            },
        )
        if (result.status !== 'success') {
            throw new Error(
                `Expected 'success status retrieving replies, got '${result.status}'`,
            )
        }
        return result.data.replies
    },
    getCurrentUser: async () => {
        const user = services.auth.getCurrentUser()
        const reference = services.auth.getCurrentUserReference()

        return !user || !reference ? null : { ...user, reference }
    },
    isAuthorizedToConverse: async () => {
        const { result } = await services.auth.requestAuth()

        return (
            result.status === 'authenticated' ||
            result.status === 'registered-and-authenticated'
        )
    },
})
