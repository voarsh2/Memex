/**
 * What the page for one shared note reads, answered by the user's server
 */
import type ContentSharingStorage from '@worldbrain/memex-common/ts/content-sharing/storage'
import { sharedAnnotationOf } from '@worldbrain/memex-common/ts/sync-server/follows'
import { noteRef, userRef } from '@worldbrain/memex-common/ts/sync-server/records-shown'
import type { ServerLibrary } from './library'

type Methods = Pick<
    ContentSharingStorage,
    'getAnnotation' | 'getPageInfoByCreatorAndUrl' | 'createAnnotations'
>

export function serverNotePageMethods(library: ServerLibrary): Methods {
    return {
        createAnnotations: async ({ annotationsByPage, listReferences }) => {
            const sharedAnnotationReferences: any = {}
            const sharedAnnotationListEntryReferences: any = {}
            for (const [pageUrl, notes] of Object.entries(annotationsByPage)) {
                for (const note of notes) {
                    const id = `${note.id}`
                    await library.addNote(
                        pageUrl,
                        note.comment ?? '',
                        `${listReferences[0].id}`,
                        {
                            id,
                            body: note.body,
                            selector: note.selector
                                ? JSON.parse(note.selector)
                                : undefined,
                            createdWhen: note.createdWhen as number,
                        },
                    )
                    sharedAnnotationReferences[note.localId] = noteRef(id)
                    sharedAnnotationListEntryReferences[note.localId] = [
                        {
                            type: 'shared-annotation-list-entry-reference',
                            id: `entry-${id}`,
                        },
                    ]
                }
            }
            return {
                sharedAnnotationReferences,
                sharedAnnotationListEntryReferences,
            }
        },
        getAnnotation: async ({ reference }) => {
            const found = await library.sharedNote(`${reference.id}`)
            if (!found) {
                return null
            }
            const { note } = found
            return {
                annotation: sharedAnnotationOf(note) as any,
                creatorReference: userRef(note.creator),
            }
        },
        // Only the address: a note shared by itself carries no page title
        getPageInfoByCreatorAndUrl: async ({
            normalizedUrl,
            creatorReference,
        }) => ({
            creatorReference,
            pageInfo: {
                normalizedUrl,
                originalUrl: `https://${normalizedUrl}`,
                sourceUrl: `https://${normalizedUrl}`,
                fullTitle: normalizedUrl,
                createdWhen: 0,
                updatedWhen: 0,
            },
            reference: {
                type: 'shared-page-info-reference',
                id: normalizedUrl,
            },
        }),
    }
}
