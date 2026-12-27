import { ContentSharingBackend } from '@worldbrain/memex-common/ts/content-sharing/backend/index'
import type { ContentSharingBackendInterface } from '@worldbrain/memex-common/ts/content-sharing/backend/types'
import { COLLECTION_DETAILS_PAGE_SIZE } from '@worldbrain/memex-common/ts/content-sharing/constants'
import type { UserReference } from '@worldbrain/memex-common/ts/web-interface/types/users'
import {
    listRef,
    noteRef,
    shownListEntry,
    shownNote,
    shownNoteListEntry,
    shownReply,
    userRef,
} from '@worldbrain/memex-common/ts/sync-server/records-shown'
import { sharedAnnotationOf } from '@worldbrain/memex-common/ts/sync-server/follows'
import type { AuthService } from '../auth/types'
import { Entry, ServerLibrary, isSharedListId } from './library'
import type { SharedNote } from '@worldbrain/memex-common/ts/sync-server/client'
import type { AutoPk } from '@worldbrain/memex-common/ts/storage/types'

type Dependencies = ConstructorParameters<typeof ContentSharingBackend>[0]
type AnnotationEntry = ReturnType<typeof shownNoteListEntry>

/** Someone's shared notes, and which of them have been replied to */
function sharedAnnotations(listId: string, notes: SharedNote[]) {
    const annotations = Object.fromEntries(
        notes.map((note) => [
            note.id,
            {
                ...sharedAnnotationOf(note),
                reference: noteRef(note.id),
                linkId: note.id,
                creator: userRef(note.creator),
            },
        ]),
    )
    const threads = notes
        .filter((note) => note.replyCount)
        .map((note) => ({
            thread: {
                updatedWhen: Date.parse(note.createdAt),
                normalizedPageUrl: note.normalizedPageUrl,
            },
            sharedAnnotation: noteRef(note.id),
            sharedList: listRef(listId),
        }))
    return { annotations, threads }
}

/**
 * Answers the space and reader screens from the user's own records. Everything
 * else is as in the in-browser backend, which has nothing in it
 */
export default class ServerContentSharingBackend extends ContentSharingBackend {
    constructor(
        dependencies: Dependencies,
        private server: {
            library: ServerLibrary
            auth: Pick<
                AuthService,
                'waitForAuthReady' | 'getCurrentUserReference'
            >
            /** The key of the invite link being looked at, if any */
            inviteKey: () => string | null
        },
    ) {
        super(dependencies)
    }

    createPageLink: ContentSharingBackend['createPageLink'] = async ({
        fullPageUrl,
    }) => {
        const link = await this.server.library.pageLink(fullPageUrl)
        return {
            remoteListId: link.listId,
            remoteListEntryId: link.entryId,
        }
    }

    private async creator(): Promise<UserReference> {
        await this.server.auth.waitForAuthReady()
        return this.server.auth.getCurrentUserReference()!
    }

    private async listEntries(listId: string, entries: Entry[]) {
        const creator = await this.creator()
        const titled = await this.server.library.titled(entries)
        return titled.map((entry) => ({
            ...shownListEntry({
                ...entry,
                listId,
                creator: entry.creator ?? `${creator.id}`,
                title: entry.title!,
            }),
            sourceUrl: entry.originalUrl,
        }))
    }

    /** Which notes each of a space's pages has */
    private async noteEntries(listId: string, entries: Entry[]) {
        const creator = await this.creator()
        const pages = new Set(entries.map((entry) => entry.normalizedUrl))
        const byPage: Record<string, AnnotationEntry[]> = {}
        const all = [
            ...(await this.server.library.notes()).map((note) => ({
                ...note,
                creator: `${creator.id}`,
            })),
            ...(await this.server.library.othersNotes(listId)).map((note) => ({
                id: note.id,
                creator: note.creator,
                pageUrl: note.normalizedPageUrl,
                createdWhen: Date.parse(note.createdAt),
            })),
        ]
        for (const note of all) {
            if (!pages.has(note.pageUrl)) {
                continue
            }
            ;(byPage[note.pageUrl] ??= []).push(
                shownNoteListEntry({
                    id: `entry-${note.id}`,
                    listId,
                    noteId: note.id,
                    creator: note.creator,
                    normalizedPageUrl: note.pageUrl,
                    when: note.createdWhen,
                }),
            )
        }
        return byPage
    }

    private async annotations(listId: string, ids: string[]) {
        const creator = await this.creator()
        const [notes, sharedNotes] = await Promise.all([
            this.server.library.noteBodies(ids),
            this.server.library.othersNotes(listId),
        ])
        const annotations = Object.fromEntries(
            notes.map((note) => [
                note.id,
                {
                    ...shownNote({
                        ...note,
                        normalizedPageUrl: note.pageUrl,
                    }),
                    reference: noteRef(note.id),
                    linkId: note.id,
                    creator,
                },
            ]),
        )
        const lastReplies = new Map(
            (
                await this.server.library.replies(notes.map((note) => note.id))
            ).map((r) => [r.noteId, r]),
        )
        const threads = [...lastReplies.values()].map((reply) => ({
            thread: {
                updatedWhen: reply.createdWhen,
                normalizedPageUrl: reply.pageUrl,
            },
            sharedAnnotation: noteRef(reply.noteId),
            sharedList: listRef(listId),
        }))
        const theirs = sharedAnnotations(
            listId,
            sharedNotes.filter((note) => ids.includes(note.id)),
        )
        return {
            annotations: { ...annotations, ...theirs.annotations },
            threads: [...threads, ...theirs.threads],
        }
    }

    /** A list someone has shared, by the ID in its link */
    private async sharedCollection(listId: string, entryId?: AutoPk) {
        const found = await this.server.library.sharedList(listId)
        if (!found) {
            const key = this.server.inviteKey()
            const invite =
                key && (await this.server.library.invitedBy(listId, key))
            return invite
                ? {
                      status: 'permission-denied' as const,
                      data: {
                          creator: invite.creator as AutoPk,
                          listTitle: invite.title,
                      },
                  }
                : { status: 'not-found' as const }
        }
        const listReference = listRef(listId)
        const shown = found.entries
            .filter((entry) => entryId == null || entry.id === entryId)
            .reverse()
        if (entryId != null && !shown.length) {
            return { status: 'not-found' as const }
        }
        const annotationEntries: Record<string, AnnotationEntry[]> = {}
        // With one page asked for, only its notes are sent, so only they are listed
        const listed =
            entryId != null
                ? found.notes.filter(
                      (note) =>
                          note.normalizedPageUrl === shown[0].normalizedUrl,
                  )
                : found.notes
        for (const note of listed) {
            const when = Date.parse(note.createdAt)
            ;(annotationEntries[note.normalizedPageUrl] ??= []).push(
                shownNoteListEntry({
                    id: `entry-${note.id}`,
                    listId,
                    noteId: note.id,
                    creator: note.creator,
                    normalizedPageUrl: note.normalizedPageUrl,
                    when,
                }),
            )
        }
        const updatedWhen = Date.parse(found.list.updatedAt)
        const role = await this.server.library.listRole(listId)
        const viewer = role ? await this.creator() : null
        return {
            status: 'success' as const,
            data: {
                retrievedList: {
                    sharedList: {
                        reference: listReference,
                        creator: userRef(found.list.creator),
                        title: found.list.title,
                        description: found.list.description ?? undefined,
                        createdWhen: updatedWhen,
                        updatedWhen,
                    },
                    creator: userRef(found.list.creator),
                    entries: shown.map((entry) => ({
                        ...shownListEntry({
                            ...entry,
                            listId,
                            title: entry.title ?? entry.originalUrl,
                            when: Date.parse(entry.createdAt),
                        }),
                        sourceUrl: entry.originalUrl,
                    })),
                    sharedListTree: null,
                },
                annotationEntries,
                ...(entryId != null ? sharedAnnotations(listId, listed) : {}),
                usersToLoad: [found.list.creator],
                // Only one's own, which is what the screen acts on
                rolesByList: viewer
                    ? {
                          [listId]: [
                              {
                                  reference: {
                                      type: 'shared-list-role-reference' as const,
                                      id: listId,
                                  },
                                  sharedList: listRef(listId),
                                  user: viewer,
                                  roleID: role!,
                                  createdWhen: updatedWhen,
                                  updatedWhen,
                              },
                          ],
                      }
                    : {},
            },
        }
    }

    processListKey: ContentSharingBackendInterface['processListKey'] = async (
        params,
    ) => ({
        success: await this.server.library.acceptInvite(
            `${params.listId}`,
            params.keyString,
        ),
    })

    addRemoteUrlsToList: ContentSharingBackendInterface['addRemoteUrlsToList'] =
        async (params) => {
            const listId = `${params.listReference.id}`
            const added: Record<
                string,
                Awaited<ReturnType<typeof this.listEntries>>[number] & {
                    id: Entry['id']
                }
            > = {}
            for (const url of params.fullPageUrls) {
                const entry = isSharedListId(listId)
                    ? await this.server.library.addToShared(listId, url)
                    : await this.server.library.addPage(listId, url)
                const [listEntry] = await this.listEntries(listId, [entry])
                added[url] = { ...listEntry, id: entry.id }
            }
            return added
        }

    loadAnnotationReplies: ContentSharingBackendInterface['loadAnnotationReplies'] =
        async (params) => {
            // A note's replies are the same in every space, so are given once
            const replies = params.listId
                ? await this.server.library.replies([`${params.annotationId}`])
                : []
            return {
                status: 'success',
                data: { replies: replies.map(shownReply) },
            }
        }

    loadCollectionDetails: ContentSharingBackendInterface['loadCollectionDetails'] =
        async (params) => {
            const listId = `${params.listId}`
            if (isSharedListId(listId)) {
                return this.sharedCollection(
                    listId,
                    'entryId' in params ? params.entryId : undefined,
                )
            }
            const creator = await this.creator()
            const space =
                creator &&
                (await this.server.library.spaces()).find(
                    (s) => s.id === listId,
                )
            if (!space) {
                return { status: 'not-found' }
            }
            const all = await this.server.library.entries(listId)
            const entryId = 'entryId' in params ? params.entryId : undefined
            const shown =
                entryId != null
                    ? all.filter((entry) => entry.id === entryId)
                    : all.slice(0, COLLECTION_DETAILS_PAGE_SIZE)
            if (entryId != null && !shown.length) {
                return { status: 'not-found' }
            }
            const annotationEntries = await this.noteEntries(
                listId,
                entryId != null ? shown : all,
            )
            const notes =
                entryId != null
                    ? await this.annotations(
                          listId,
                          Object.values(annotationEntries)
                              .flat()
                              .map((entry) => entry.sharedAnnotation.id),
                      )
                    : undefined
            const sharedList = {
                reference: listRef(listId),
                creator,
                title: space.name,
                description: space.description,
                createdWhen: 0,
                updatedWhen: 0,
            }
            return {
                status: 'success',
                data: {
                    retrievedList: {
                        sharedList,
                        creator,
                        entries: await this.listEntries(listId, shown),
                        sharedListTree: null,
                    },
                    annotationEntries,
                    ...notes,
                    usersToLoad: [
                        ...new Set([
                            creator.id,
                            ...all.flatMap((entry) => entry.creator ?? []),
                            ...Object.values(annotationEntries)
                                .flat()
                                .map((entry) => entry.creator.id),
                        ]),
                    ],
                    rolesByList: {},
                },
            }
        }

    loadCollectionDetailsPage: ContentSharingBackendInterface['loadCollectionDetailsPage'] =
        async (params) => {
            const listId = `${params.listId}`
            // A shared list comes whole
            if (isSharedListId(listId)) {
                return { status: 'success', data: { entries: [] } }
            }
            const next = (await this.server.library.entries(listId))
                .filter((entry) => entry.when < params.from)
                .slice(0, COLLECTION_DETAILS_PAGE_SIZE)
            return {
                status: 'success',
                data: { entries: await this.listEntries(listId, next) },
            }
        }

    loadAnnotationsWithThreads: ContentSharingBackendInterface['loadAnnotationsWithThreads'] =
        async (params) => {
            const ids = Object.values(params.annotationIds).flat() as string[]
            if (isSharedListId(params.listId)) {
                const found = await this.server.library.sharedList(
                    params.listId,
                )
                const notes = (found?.notes ?? []).filter((note) =>
                    ids.includes(note.id),
                )
                return {
                    status: 'success',
                    data: {
                        ...sharedAnnotations(params.listId, notes),
                        usersToLoad: [...new Set(notes.map((n) => n.creator))],
                    },
                }
            }
            const { annotations, threads } = await this.annotations(
                params.listId,
                ids,
            )
            return {
                status: 'success',
                data: {
                    annotations,
                    threads,
                    usersToLoad: [
                        ...new Set([
                            (await this.creator()).id,
                            ...Object.values(annotations).map(
                                (note) => note.creator.id,
                            ),
                        ]),
                    ],
                },
            }
        }
}
