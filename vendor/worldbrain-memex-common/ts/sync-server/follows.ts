/**
 * Followed lists and what is new in them, kept on one's own Supabase, behind the
 * interfaces which the follow button, the feed page and the extension's
 * activity indicator already use
 */
import type ActivityFollowsStorage from '../activity-follows/storage'
import type { ActivityStreamsStorage } from '../activity-streams/storage/types'
import type {
    ActivityStreamResultGroup,
    ActivityStreamsService,
} from '../activity-streams/types'
import type { ContentSharingBackendInterface } from '../content-sharing/backend/types'
import type ContentSharingStorage from '../content-sharing/storage'
import type { SupabaseAuthService } from './auth'
import type { SharedNote } from './client'
import {
    listRef,
    noteRef,
    shownListEntry,
    shownNote,
    shownNoteListEntry,
    threadRef,
    userRef,
} from './records-shown'

type Auth = Pick<SupabaseAuthService, 'getAccess' | 'requireAccess'>

export interface FollowedSharedList {
    id: string
    creator: string
    title: string
    description: string | null
    createdAt: string
    updatedAt: string
    /** SharedListRoleID, if one has been given a role in it */
    role: number | null
}

interface FeedList {
    id: string
    title: string
    creator: string
}

interface FeedEvent {
    type: 'entry' | 'note' | 'reply'
    at: string
    actor: string
    list: FeedList | null
    entry: {
        id: string
        normalizedUrl: string
        originalUrl: string
        title: string | null
    } | null
    note?: {
        id: string
        creator: string
        normalizedPageUrl: string
        comment: string | null
        body: string | null
    }
    reply?: { id: string; content: string }
}

export async function followedSharedLists(
    auth: Auth,
): Promise<FollowedSharedList[]> {
    const { client, token } = await auth.requireAccess()
    return client.call('get_followed_lists', {}, token)
}

async function followList(auth: Auth, listId: string, follow: boolean) {
    const { client, token } = await auth.requireAccess()
    await client.call(
        'follow_list',
        { p_list: listId, p_follow: follow },
        token,
    )
}

type FollowMethods = Pick<
    ActivityFollowsStorage,
    | 'storeFollow'
    | 'deleteFollow'
    | 'isEntityFollowedByUser'
    | 'getAllFollowsByCollection'
>

/** Only lists can be followed. To put in place of those in the browser */
export function serverFollowMethods(auth: Auth): FollowMethods {
    const prepare = (
        listId: string,
        userId: string | number,
        createdWhen = Date.now(),
    ) => ({
        reference: {
            type: 'activity-follow-reference' as const,
            id: listId,
        },
        userReference: { type: 'user-reference' as const, id: userId },
        objectId: listId,
        collection: 'sharedList',
        createdWhen,
    })
    return {
        storeFollow: async (args) => {
            await followList(auth, `${args.objectId}`, true)
            return prepare(`${args.objectId}`, args.userReference.id)
        },
        deleteFollow: async (args) => {
            await followList(auth, `${args.objectId}`, false)
        },
        isEntityFollowedByUser: async (args) =>
            (await followedSharedLists(auth)).some(
                (list) => list.id === `${args.objectId}`,
            ),
        getAllFollowsByCollection: async ({ collection, userReference }) =>
            collection !== 'sharedList'
                ? []
                : (await followedSharedLists(auth)).map((list) =>
                      prepare(list.id, userReference.id),
                  ),
    }
}

/** One item of the feed: what was new about one list, page or note */
function toActivity(event: FeedEvent) {
    const when = Date.parse(event.at)
    const user = (id: string) => ({ reference: userRef(id) })
    const list = event.list && {
        reference: listRef(event.list.id),
        title: event.list.title,
        createdWhen: when,
        updatedWhen: when,
    }
    const entry = event.entry && {
        reference: {
            type: 'shared-list-entry-reference' as const,
            id: event.entry.id,
        },
        normalizedUrl: event.entry.normalizedUrl,
        originalUrl: event.entry.originalUrl,
        entryTitle: event.entry.title ?? event.entry.normalizedUrl,
        createdWhen: when,
        updatedWhen: when,
    }
    if (event.type === 'entry') {
        return {
            group: `entry:${list!.reference.id}`,
            entityType: 'sharedList',
            entity: list!.reference,
            activityType: 'sharedListEntry',
            id: entry!.reference.id,
            activity: {
                entry,
                entryCreator: user(event.actor),
                list,
                listCreator: user(event.list!.creator),
            },
        }
    }

    const note = event.note!
    const pageUrl = note.normalizedPageUrl
    const pageInfo = {
        reference: {
            type: 'shared-page-info-reference' as const,
            id: pageUrl,
        },
        normalizedUrl: pageUrl,
        originalUrl: event.entry?.originalUrl ?? `https://${pageUrl}`,
        fullTitle: event.entry?.title ?? pageUrl,
        createdWhen: when,
        updatedWhen: when,
    }
    const annotation = {
        reference: noteRef(note.id),
        normalizedPageUrl: pageUrl,
        comment: note.comment ?? undefined,
        body: note.body ?? undefined,
        createdWhen: when,
        updatedWhen: when,
        uploadedWhen: when,
    }

    if (event.type === 'note') {
        return {
            group: `note:${list!.reference.id}:${pageUrl}`,
            entityType: 'sharedListEntry',
            entity: entry?.reference ?? list!.reference,
            activityType: 'annotationListEntry',
            id: note.id,
            activity: {
                annotation,
                pageInfo,
                listEntryCreator: user(note.creator),
                list: entry ? list : undefined,
            },
        }
    }
    const reply = {
        reference: {
            type: 'conversation-reply-reference' as const,
            id: event.reply!.id,
        },
        previousReplyReference: null,
        content: event.reply!.content,
        normalizedPageUrl: pageUrl,
        createdWhen: when,
    }
    return {
        group: `reply:${note.id}`,
        entityType: 'conversationThread',
        entity: threadRef(note.id),
        activityType: 'conversationReply',
        id: reply.reference.id,
        activity: {
            normalizedPageUrl: pageUrl,
            listEntryId: event.entry?.id,
            pageInfo,
            sharedList: list ?? undefined,
            replyCreator: user(event.actor),
            reply,
            annotationCreator: user(note.creator),
            annotation,
        },
    }
}

async function feedState(auth: Auth) {
    const { client, token } = await auth.requireAccess()
    const [state] = await client.select<{
        activity_at: string | null
        seen_at: string | null
    }>(token, 'feed_state', { select: 'activity_at,seen_at' })
    return {
        activityAt: state?.activity_at ? Date.parse(state.activity_at) : null,
        seenAt: state?.seen_at ? Date.parse(state.seen_at) : null,
    }
}

export function serverActivityStreamsService(
    auth: Auth,
): ActivityStreamsService {
    return {
        getHomeFeedActivities: async ({ limit, offset }) => {
            const { client, token } = await auth.requireAccess()
            const events = await client.call<FeedEvent[]>(
                'get_feed',
                { p_limit: limit, p_offset: offset },
                token,
            )
            const groups = new Map<string, any>()
            for (const event of events) {
                const { group, id, activity, ...of } = toActivity(event)
                let found = groups.get(group)
                if (!found) {
                    found = { id: group, ...of, activities: [] }
                    groups.set(group, found)
                }
                found.activities.push({ id, activity })
            }
            return {
                activityGroups: [
                    ...groups.values(),
                ] as ActivityStreamResultGroup[],
                hasMore: events.length === limit,
            }
        },
        getRawFeedActivitiesForDebug: async ({ limit, offset }) => {
            const { client, token } = await auth.requireAccess()
            return client.call(
                'get_feed',
                { p_limit: limit, p_offset: offset },
                token,
            )
        },
        getHomeFeedInfo: async () => ({
            latestActivityTimestamp: (await feedState(auth)).activityAt,
        }),
        followEntity: async ({ entityType, entity }) => {
            // The server works out for itself who to tell about replies
            if (entityType === 'sharedList') {
                await followList(auth, `${(entity as any).id}`, true)
            }
        },
        unfollowEntity: async ({ entityType, entity }) => {
            if (entityType === 'sharedList') {
                await followList(auth, `${(entity as any).id}`, false)
            }
        },
        // Recorded by the server as things are saved
        addActivity: async () => {},
    }
}

/** When the feed was last looked at, the same on every device */
export function serverActivityStreamsStorage(
    auth: Auth,
): Pick<
    ActivityStreamsStorage,
    'updateHomeFeedTimestamp' | 'retrieveHomeFeedTimestamp'
> {
    return {
        updateHomeFeedTimestamp: async ({ timestamp }) => {
            const { seenAt } = await feedState(auth)
            const { client, token } = await auth.requireAccess()
            await client.call(
                'set_feed_seen',
                { p_at: new Date(timestamp).toISOString() },
                token,
            )
            return { previousTimestamp: seenAt }
        },
        retrieveHomeFeedTimestamp: async () => {
            const { seenAt } = await feedState(auth)
            return seenAt ? { timestamp: seenAt } : null
        },
    }
}

/** A shared note in the form the screens read */
export const sharedAnnotationOf = (note: SharedNote) =>
    shownNote({ ...note, createdWhen: Date.parse(note.createdAt) })

async function readList(auth: Auth, listId: string) {
    const { client, token } = await auth.requireAccess()
    return client.sharedList(listId, token)
}

type FollowedListBackend = Pick<
    ContentSharingBackendInterface,
    | 'loadUserFollowedLists'
    | 'loadEntriesForLists'
    | 'loadPageAnnotationRefsForLists'
>

/** What the extension copies down about the lists which are followed */
export function serverFollowedListBackend(auth: Auth): FollowedListBackend {
    return {
        loadUserFollowedLists: async () =>
            (await auth.getAccess())
                ? {
                      status: 'success',
                      data: (await followedSharedLists(auth)).map((list) => ({
                          id: list.id,
                          creator: list.creator,
                          title: list.title,
                          description: list.description ?? undefined,
                          createdWhen: Date.parse(list.createdAt),
                          updatedWhen: Date.parse(list.updatedAt),
                      })),
                  }
                : { status: 'permission-denied' },
        // All of each, whatever time is asked from: what is already held is
        // matched by page, and a device's clock need not agree with the server's
        loadEntriesForLists: async ({ listIds }) => {
            const result: any = {}
            const user = (await auth.getAccess())?.userId
            for (const { listId } of user ? listIds : []) {
                const found = await readList(auth, `${listId}`)
                if (!found) {
                    result[listId] = { status: 'not-found' }
                    continue
                }
                const notesByPage: any = {}
                for (const note of found.notes) {
                    if (note.creator === user) {
                        continue
                    }
                    const { normalizedPageUrl } = note
                    ;(notesByPage[normalizedPageUrl] ??= []).push(
                        shownNoteListEntry({
                            id: `${found.list.id}:${note.id}`,
                            listId: found.list.id,
                            noteId: note.id,
                            creator: note.creator,
                            normalizedPageUrl,
                            when: Date.parse(note.createdAt),
                        }),
                    )
                }
                result[listId] = {
                    status: 'success',
                    data: {
                        listEntries: found.entries.map((entry) =>
                            shownListEntry({
                                ...entry,
                                listId: found.list.id,
                                title: entry.title ?? entry.normalizedUrl,
                                when: Date.parse(entry.createdAt),
                            }),
                        ),
                        annotationListEntries: notesByPage,
                    },
                }
            }
            return result
        },
        loadPageAnnotationRefsForLists: async ({
            listIds,
            normalizedPageUrl,
        }) => {
            const result: any = {}
            for (const listId of listIds) {
                const found = await readList(auth, `${listId}`)
                result[listId] = found
                    ? {
                          status: 'success',
                          data: found.notes
                              .filter(
                                  (note) =>
                                      note.normalizedPageUrl ===
                                      normalizedPageUrl,
                              )
                              .map((note) => noteRef(note.id)),
                      }
                    : { status: 'not-found' }
            }
            return result
        },
    }
}

/** Others' notes by their shared IDs */
export function serverSharedNoteMethods(
    auth: Auth,
): Pick<ContentSharingStorage, 'getAnnotations'> {
    return {
        getAnnotations: async ({ references }) => {
            const { client, token } = await auth.requireAccess()
            const found = await Promise.all(
                references.map((ref) => client.sharedNote(`${ref.id}`, token)),
            )
            const result: any = {}
            for (const { note } of found.filter(Boolean) as Array<{
                note: SharedNote
            }>) {
                result[note.id] = {
                    ...sharedAnnotationOf(note),
                    reference: noteRef(note.id),
                    creator: userRef(note.creator),
                }
            }
            return result
        },
    }
}
