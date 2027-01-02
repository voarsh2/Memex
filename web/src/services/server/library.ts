import {
    isMissingFile,
    mediaPath,
    ServerAddress,
    SupabaseClient,
} from '@worldbrain/memex-common/ts/sync-server/client'
import type {
    ServerAccess,
    SupabaseAuthService,
} from '@worldbrain/memex-common/ts/sync-server/auth'
import type { NoteReply } from '@worldbrain/memex-common/ts/sync-server/records-shown'
import type { ProfileAccess } from '@worldbrain/memex-common/ts/sync-server/users'
import { unpackArchive } from '@worldbrain/memex-common/ts/page-versions/archive'
import type { PageArchive } from '@worldbrain/memex-common/ts/page-versions/types'
import { followedSharedLists } from '@worldbrain/memex-common/ts/sync-server/follows'
import { acceptListKey } from '@worldbrain/memex-common/ts/sync-server/invites'
import { SharedListRoleID } from '@worldbrain/memex-common/ts/content-sharing/types'
import { createPageLinkListTitle } from '@worldbrain/memex-common/ts/content-sharing/utils'
import { LocationSchemeType } from '@worldbrain/memex-common/ts/personal-cloud/storage/types'
import { normalizeUrl } from '@worldbrain/memex-common/ts/url-utils/normalize'
import { isOfContentType } from './content-type'
import { safeHtml } from './safe-html'
import type { AnyConsumptionProgress, ReadingConsumptionProgress, VideoConsumptionProgress } from '../../features/consumption-progress/types'
import { listenForChanges } from '@worldbrain/memex-common/ts/sync-server/live'
import { CONSUMPTION_PROGRESS_SCHEMA_VERSION, CONSUMPTION_PROGRESS_COLLECTION, READING_CONSUMPTION_PROGRESS_COLLECTION, CONSUMPTION_SESSION_COLLECTION } from '@worldbrain/memex-common/ts/consumption-progress/constants'
import type { ConsumptionSession } from '@worldbrain/memex-common/ts/consumption-progress/types'

/** The most the server answers with at once */
const ROWS = 1000
/** How many addresses are asked about in one request, to keep it short */
const URLS = 20

/** Holds every saved page, as those in no space have nowhere else to show */
export const ALL_PAGES_LIST = 'all-saved-pages'

export interface Space {
    id: string
    name: string
    description?: string
    pages: number
}

export interface Entry {
    id: string
    normalizedUrl: string
    originalUrl: string
    /** Unique within its space, as the next screenful is asked for by it */
    when: number
    title?: string
    /** Who added it, where that was someone else */
    creator?: string
}

export interface Note {
    id: string
    localId: string
    pageUrl: string
    createdWhen: number
}

export interface SpaceShare {
    id: string
    isPrivate: boolean
}

/**
 * What this web app lists as one's own it names itself. Any other ID is a
 * shared one: the extension's `sharedList-…`, or one kept from memex.social
 */
export const isSharedListId = (id: string) =>
    id !== ALL_PAGES_LIST && !id.startsWith('space-')
export const isSharedNoteId = (id: string) => !id.startsWith('note-')

/** One's own spaces are not all digits, which would be taken for a number */
const spaceIdOf = (listId: number) => `space-${listId}`
const listIdOf = (spaceId: string) => Number(spaceId.replace('space-', ''))

/** Signed in if possible: some things are open to anyone who has their ID */
export async function openAccess(
    auth: Pick<SupabaseAuthService, 'getAccess'>,
    address: ServerAddress,
): Promise<ProfileAccess> {
    // A session which has ended must not stop what needs none
    const access = await auth.getAccess().catch(() => null)
    return access ?? { client: new SupabaseClient(address) }
}

const hashId = async (prefix: string, text: string) => {
    const digest = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(text),
    )
    const bytes = [...new Uint8Array(digest).slice(0, 12)]
    return prefix + bytes.map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** The HTML the extension saved of a page, made safe to show */
async function savedHtml(
    client: SupabaseClient,
    token: string,
    userId: string,
    originalUrl: string,
): Promise<string | null> {
    const path = await mediaPath(userId, 'htmlBody', normalizeUrl(originalUrl))
    let html: string
    try {
        html = await (await client.download(token, path)).text()
    } catch (err) {
        if (err.status === 404 || err.status === 400) {
            return null
        }
        throw err
    }
    return safeHtml(html, originalUrl)
}

/** Text to look for anywhere, with nothing in it taken as a wildcard */
const anywhere = (text: string) => `*${text.replace(/[\\%_]/g, '\\$&')}*`

/** Quoted, so that commas and brackets in it are not read as part of a filter */
const quoted = (value: string) => `"${value.replace(/["\\]/g, '\\$&')}"`

const inList = (values: string[]) => `in.(${values.map(quoted).join(',')})`

/**
 * What the signed-in user has synced to their server, read as screens ask for
 * it. Lists of what there is are small and kept; titles and note bodies are
 * fetched for what is on screen. Only reads from the server
 */
export class ServerLibrary {
    private kept = new Map<string, Promise<unknown>>()
    private webDeviceIdValue: string | null = null

    constructor(
        private deps: { auth: SupabaseAuthService; address: ServerAddress },
    ) {}

    webDeviceId(): string {
        if (this.webDeviceIdValue) {
            return this.webDeviceIdValue
        }
        const key = 'memex.web-sync-device-id'
        const existing =
            typeof window !== 'undefined' ? window.localStorage.getItem(key) : null
        const id = existing ?? crypto.randomUUID()
        if (!existing && typeof window !== 'undefined') {
            window.localStorage.setItem(key, id)
        }
        this.webDeviceIdValue = id
        return id
    }

    async getConsumptionProgress(
        resourceKey: string,
    ): Promise<VideoConsumptionProgress | null> {
        const { client, token } = await this.deps.auth.requireAccess()
        const rows = await client.records<{
            key: string
            data: VideoConsumptionProgress
        }>(token, 'consumptionProgress', {
            key: `eq.${quoted(resourceKey)}`,
            select: 'key,data',
            limit: '1',
        })
        return rows[0]?.data ?? null
    }

    async setConsumptionProgress(
        progress: VideoConsumptionProgress,
    ): Promise<void> {
        const { client, token } = await this.deps.auth.requireAccess()
        await client.pushNew(token, {
            deviceId: this.webDeviceId(),
            schemaVersion: CONSUMPTION_PROGRESS_SCHEMA_VERSION,
            changes: [
                {
                    collection: 'consumptionProgress',
                    key: progress.resourceKey,
                    operation: 'put',
                    value: progress,
                    changedWhen: progress.updatedAt,
                },
            ],
        })
    }

    async deleteConsumptionProgress(resourceKey: string): Promise<void> {
        await this.deleteConsumptionSessions(resourceKey)
        const { client, token } = await this.deps.auth.requireAccess()
        await client.pushNew(token, {
            deviceId: this.webDeviceId(),
            schemaVersion: CONSUMPTION_PROGRESS_SCHEMA_VERSION,
            changes: [
                {
                    collection: 'consumptionProgress',
                    key: resourceKey,
                    operation: 'delete',
                    changedWhen: Date.now(),
                },
            ],
        })
    }

    async isPageKept(url: string): Promise<boolean> {
        const found = await this.stored('pages', 'url', normalizeUrl(url))
        return !!found.length
    }

    async getReadingConsumptionProgress(resourceKey: string): Promise<ReadingConsumptionProgress | null> {
        const { client, token } = await this.deps.auth.requireAccess()
        const rows = await client.records<{ key: string; data: ReadingConsumptionProgress }>(
            token, READING_CONSUMPTION_PROGRESS_COLLECTION,
            { key: `eq.${quoted(resourceKey)}`, select: 'key,data', limit: '1' },
        )
        return rows[0]?.data ?? null
    }

    async setReadingConsumptionProgress(progress: ReadingConsumptionProgress): Promise<void> {
        const { client, token } = await this.deps.auth.requireAccess()
        await client.pushNew(token, {
            deviceId: this.webDeviceId(), schemaVersion: CONSUMPTION_PROGRESS_SCHEMA_VERSION,
            changes: [{ collection: READING_CONSUMPTION_PROGRESS_COLLECTION, key: progress.resourceKey,
                operation: 'put', value: progress, changedWhen: progress.updatedAt }],
        })
    }

    async deleteReadingConsumptionProgress(resourceKey: string): Promise<void> {
        await this.deleteConsumptionSessions(resourceKey)
        const { client, token } = await this.deps.auth.requireAccess()
        await client.pushNew(token, {
            deviceId: this.webDeviceId(), schemaVersion: CONSUMPTION_PROGRESS_SCHEMA_VERSION,
            changes: [{ collection: READING_CONSUMPTION_PROGRESS_COLLECTION, key: resourceKey,
                operation: 'delete', changedWhen: Date.now() }],
        })
    }

    async listConsumptionSessions(): Promise<ConsumptionSession[]> {
        const rows = await this.allOf<{ data: ConsumptionSession }>(
            ({ client, token }, page) => client.records(token, CONSUMPTION_SESSION_COLLECTION, {
                ...page, select: 'data', order: 'key_hash',
            }),
        )
        return rows.map((row) => row.data)
    }

    async addConsumptionSession(session: ConsumptionSession): Promise<void> {
        const { client, token } = await this.deps.auth.requireAccess()
        const existing = await client.records<{ data: ConsumptionSession }>(
            token, CONSUMPTION_SESSION_COLLECTION,
            { key: `eq.${quoted(session.id)}`, select: 'data', limit: '1' },
        )
        if (existing.length) {
            return
        }
        await client.pushNew(token, {
            deviceId: this.webDeviceId(), schemaVersion: CONSUMPTION_PROGRESS_SCHEMA_VERSION,
            changes: [{ collection: CONSUMPTION_SESSION_COLLECTION, key: session.id,
                operation: 'put', value: session, changedWhen: session.finishedAt ?? Date.now() }],
        })
    }

    /** With a snapshot goes its history */
    private async deleteConsumptionSessions(resourceKey: string): Promise<void> {
        const sessions = (await this.listConsumptionSessions()).filter(
            (session) => session.resourceKey === resourceKey,
        )
        if (!sessions.length) {
            return
        }
        const { client, token } = await this.deps.auth.requireAccess()
        await client.pushNew(token, {
            deviceId: this.webDeviceId(), schemaVersion: CONSUMPTION_PROGRESS_SCHEMA_VERSION,
            changes: sessions.map((session) => ({ collection: CONSUMPTION_SESSION_COLLECTION,
                key: session.id, operation: 'delete' as const, changedWhen: Date.now() })),
        })
    }

    async listConsumptionProgress(): Promise<AnyConsumptionProgress[]> {
        const pageRecords = <T>(collection: string) => this.allOf<{ key: string; data: T }>(
            ({ client, token }, page) => client.records(token, collection, {
                ...page, select: 'key,data', order: 'key_hash',
            }),
        )
        const [videos, readings] = await Promise.all([
            pageRecords<VideoConsumptionProgress>(CONSUMPTION_PROGRESS_COLLECTION),
            pageRecords<ReadingConsumptionProgress>(READING_CONSUMPTION_PROGRESS_COLLECTION),
        ])
        return [...videos, ...readings].map((record) => record.data)
    }

    private once<T>(key: string, load: () => Promise<T>): Promise<T> {
        let found = this.kept.get(key) as Promise<T> | undefined
        if (!found) {
            found = load()
            this.kept.set(key, found)
            // Asked again next time, not failed for good
            found.catch(() => this.kept.delete(key))
        }
        return found
    }

    /** Asks for one screenful of rows after another, until there are no more */
    private async allOf<Row>(
        ask: (
            access: ServerAccess,
            page: { order: string; limit: string; offset: string },
        ) => Promise<Row[]>,
    ): Promise<Row[]> {
        const all: Row[] = []
        for (let offset = 0; ; offset += ROWS) {
            const rows = await ask(await this.deps.auth.requireAccess(), {
                order: 'url_hash',
                limit: `${ROWS}`,
                offset: `${offset}`,
            })
            all.push(...rows)
            if (rows.length < ROWS) {
                return all
            }
        }
    }

    /** Every row of one kind, with the fields named */
    private rows<Row>(
        collection: string,
        select: string,
        filter: { [name: string]: string } = {},
    ): Promise<Row[]> {
        return this.allOf<Row>(({ client, token }, page) =>
            client.records<Row>(token, collection, {
                ...filter,
                ...page,
                select,
                order: 'key_hash',
            }),
        )
    }

    private async rowsByUrl<Row>(
        collection: string,
        field: string,
        urls: string[],
    ): Promise<Row[]> {
        const chunks: string[][] = []
        for (let at = 0; at < urls.length; at += URLS) {
            chunks.push(urls.slice(at, at + URLS))
        }
        const found = await Promise.all(
            chunks.map((chunk) =>
                this.rows<{ data: Row }>(collection, 'data', {
                    [`data->>${field}`]: inList(chunk),
                }),
            ),
        )
        return found.flat().map((row) => row.data)
    }

    private listEntries() {
        return this.once('entries', () =>
            this.rows<{
                listId: number
                url: string
                fullUrl: string
                when: number
            }>(
                'pageListEntries',
                'listId:data->listId,url:data->>pageUrl,' +
                    'fullUrl:data->>fullUrl,when:data->createdAt',
            ),
        )
    }

    private allPages(): Promise<
        { url: string; fullUrl: string; title: string; when: number }[]
    > {
        return this.once('pages', async () => {
            const [pages, visits, bookmarks] = await Promise.all([
                this.rows<{ url: string; fullUrl: string; title: string }>(
                    'pages',
                    'url:data->>url,fullUrl:data->>fullUrl,title:data->>fullTitle',
                ),
                ...(['visits', 'bookmarks'] as const).map((collection) =>
                    this.rows<{ url: string; time: number }>(
                        collection,
                        'url:data->>url,time:data->time',
                    ),
                ),
            ])
            const savedAt = new Map<string, number>()
            for (const { url, time } of [...visits, ...bookmarks]) {
                savedAt.set(url, Math.max(time, savedAt.get(url) ?? 0))
            }
            return pages.map((page) => ({
                ...page,
                when: savedAt.get(page.url) ?? 0,
            }))
        })
    }

    spaces(): Promise<Space[]> {
        return this.once('spaces', async () => {
            const [lists, descriptions, entries, pages] = await Promise.all([
                this.rows<{ id: number; name: string; type?: string }>(
                    'customLists',
                    'id:data->id,name:data->>name,type:data->>type',
                ),
                this.rows<{ id: number; description: string }>(
                    'customListDescriptions',
                    'id:data->listId,description:data->>description',
                ),
                this.listEntries(),
                this.rows<{ url: string }>('pages', 'url:data->>url'),
            ])
            const urls = new Map<number, Set<string>>()
            for (const entry of entries) {
                const found = urls.get(entry.listId) ?? new Set<string>()
                urls.set(entry.listId, found.add(entry.url))
            }
            // A page link is kept as a list, but is no space of one's own
            const own = lists
                .filter((list) => list.type !== 'page-link')
                .sort((a, b) => a.name.localeCompare(b.name))
            return [
                {
                    id: ALL_PAGES_LIST,
                    name: 'All saved pages',
                    pages: pages.length,
                },
                ...own.map((list) => ({
                    id: spaceIdOf(list.id),
                    name: list.name,
                    description: descriptions.find((d) => d.id === list.id)
                        ?.description,
                    pages: urls.get(list.id)?.size ?? 0,
                })),
            ]
        })
    }

    /** What others have added to a space which is shared */
    private others(spaceId: string) {
        return this.once(`others:${spaceId}`, async () => {
            const share =
                spaceId === ALL_PAGES_LIST
                    ? null
                    : await this.spaceShare(spaceId)
            const list = share && (await this.sharedList(share.id))
            const { userId } = await this.deps.auth.requireAccess()
            const theirs = <T extends { creator: string }>(all: T[] = []) =>
                all.filter((item) => item.creator !== userId)
            return {
                entries: theirs(list?.entries),
                notes: theirs(list?.notes),
            }
        })
    }

    async othersNotes(spaceId: string) {
        return (await this.others(spaceId)).notes
    }

    private async othersEntries(spaceId: string) {
        return (await this.others(spaceId)).entries.map((entry) => ({
            url: entry.normalizedUrl,
            fullUrl: entry.originalUrl,
            when: Date.parse(entry.createdAt),
            title: entry.title ?? entry.normalizedUrl,
            creator: entry.creator,
        }))
    }

    /** A space's pages, newest first */
    entries(spaceId: string): Promise<Entry[]> {
        return this.once(`space:${spaceId}`, async () => {
            const found: {
                url: string
                fullUrl: string
                when: number
                title?: string
                creator?: string
            }[] =
                spaceId === ALL_PAGES_LIST
                    ? await this.allPages()
                    : [
                          // First, so that one's own copy of a page is kept
                          ...(await this.othersEntries(spaceId)),
                          ...(await this.listEntries()).filter(
                              (e) => spaceIdOf(e.listId) === spaceId,
                          ),
                      ]
            const unique = [
                ...new Map(found.map((e) => [e.url, e])).values(),
            ].sort((a, b) => b.when - a.when)
            let last = Infinity
            return Promise.all(
                unique.map((entry) => {
                    const when = (last = Math.min(entry.when, last - 1))
                    return hashId('page-', `${spaceId} ${entry.url}`).then(
                        (id): Entry => ({
                            id,
                            normalizedUrl: entry.url,
                            originalUrl: entry.fullUrl,
                            when,
                            title: entry.title,
                            creator: entry.creator,
                        }),
                    )
                }),
            )
        })
    }

    /** Pages with the word in their title, address, notes or text */
    private pagesMatching(word: string): Promise<Set<string>> {
        return this.once(`word:${word}`, async () => {
            const like = anywhere(word)
            const match = (...fields: string[]) => ({
                or: `(${fields
                    .map((field) => `data->>${field}.ilike.${quoted(like)}`)
                    .join(',')})`,
            })
            const [pages, notes, texts] = await Promise.all([
                this.rows<{ url: string }>(
                    'pages',
                    'url:data->>url',
                    match('fullTitle', 'url'),
                ),
                this.rows<{ url: string }>(
                    'annotations',
                    'url:data->>pageUrl',
                    match('comment', 'body'),
                ),
                this.allOf<{ url: string }>(({ client, token }, page) =>
                    client.selectPageTexts<{ url: string }>(token, {
                        ...page,
                        select: 'url:page_url',
                        text: `ilike.${like}`,
                    }),
                ),
            ])
            return new Set([...pages, ...notes, ...texts].map((row) => row.url))
        })
    }

    /** By forms of words, mistyped words and, where set up, meaning */
    private serverMatching(query: string): Promise<Set<string>> {
        return this.once(`search:${query}`, async () => {
            const { client, token } = await this.deps.auth.requireAccess()
            return new Set(await client.searchPages(token, query))
        })
    }

    /** Those of a space's pages which have every word and fit the filters */
    async search(
        spaceId: string,
        filters: {
            query: string
            from?: number
            to?: number
            contentType?: string
        },
    ): Promise<Entry[]> {
        const { from, to, contentType } = filters
        const within = (await this.entries(spaceId)).filter(
            (entry) =>
                (!from || entry.when >= from) &&
                (!to || entry.when <= to) &&
                (!contentType ||
                    isOfContentType(contentType, entry.normalizedUrl)),
        )
        const query = filters.query.trim()
        // Asked at the same time: it adds what matching text alone misses
        const further = query
            ? this.serverMatching(query).catch((err) => {
                  console.warn('Could not search further', err)
                  return new Set<string>()
              })
            : undefined
        let found = within
        for (const word of filters.query.split(/\s+/).filter(Boolean)) {
            const pages = await this.pagesMatching(word)
            // Others' pages are not among one's records, so are matched here
            found = found.filter(
                (entry) =>
                    pages.has(entry.normalizedUrl) ||
                    (entry.creator &&
                        `${entry.title} ${entry.originalUrl}`
                            .toLowerCase()
                            .includes(word.toLowerCase())),
            )
        }
        if (!further) {
            return found
        }
        const also = await further
        const matched = new Set(found)
        return within.filter(
            (entry) => matched.has(entry) || also.has(entry.normalizedUrl),
        )
    }

    /** Where the server passes chat requests on to its AI gateway */
    async aiEndpoint() {
        const { client, token } = await this.deps.auth.requireAccess()
        return {
            url: `${client.server.url}/functions/v1/ai`,
            headers: {
                apikey: client.server.key,
                Authorization: `Bearer ${token}`,
            },
        }
    }

    /**
     * The file of a PDF which was uploaded from one's own device, as its
     * address at memex.cloud holds nothing to load. Null if there is none
     */
    async uploadedPdf(originalUrl: string): Promise<Blob | null> {
        const access = await this.deps.auth.getAccess()
        if (!access) {
            return null
        }
        const locators = await this.rowsByUrl<{
            location: string
            locationScheme: string
        }>('locators', 'normalizedUrl', [normalizeUrl(originalUrl)])
        const upload = locators.find(
            (locator) =>
                locator.locationScheme === LocationSchemeType.UploadStorage,
        )
        if (!upload) {
            return null
        }
        const path = await mediaPath(access.userId, 'pdf', upload.location)
        try {
            return await access.client.download(access.token, path)
        } catch (err) {
            if (isMissingFile(err)) {
                return null
            }
            throw err
        }
    }

    /** The words of a page, as the extension sent them or from its saved copy */
    async pageText(
        normalizedUrl: string,
        originalUrl: string,
    ): Promise<string | null> {
        const { client, token } = await this.deps.auth.requireAccess()
        const [row] = await client.selectPageTexts<{ text: string }>(token, {
            select: 'text',
            page_url: `eq.${normalizedUrl}`,
        })
        if (row) {
            return row.text
        }
        const copy = await this.pageCopy(originalUrl)
        return (
            copy &&
            new DOMParser()
                .parseFromString(copy, 'text/html')
                .body.textContent!.trim()
        )
    }

    /** Sends changes to the server, from where the extension picks them up */
    private async write(
        changes: {
            collection: string
            key: unknown
            value?: object
        }[],
    ) {
        // One write at a time, across tabs too, as they share a device
        await navigator.locks.request('memex-server-write', async () => {
            const { client, token } = await this.deps.auth.requireAccess()
            let deviceId = window.localStorage.getItem('memex-web-device')
            if (!deviceId) {
                deviceId = crypto.randomUUID()
                window.localStorage.setItem('memex-web-device', deviceId)
            }
            // The newest shape of record which the extension has sent
            const [newest] = await client.records<{ schema_version: string }>(
                token,
                changes[0].collection,
                {
                    select: 'schema_version',
                    order: 'schema_version.desc',
                    limit: '1',
                },
            )
            await client.pushNew(token, {
                deviceId,
                schemaVersion:
                    newest?.schema_version ??
                    new Date().toISOString().slice(0, 10),
                changes: changes.map((change) => ({
                    ...change,
                    operation: change.value ? 'put' : 'delete',
                    changedWhen: Date.now(),
                })),
            })
        })
        this.forget()
    }

    private watchers = new Set<() => void>()
    private stopWatching?: Promise<() => void>

    /**
     * Tells of changes reaching the server, this tab's own among them, and of
     * any missed while not connected. Returns what stops the telling
     */
    watch(onChange: () => void): () => void {
        this.watchers.add(onChange)
        const tell = () => {
            this.forget()
            this.watchers.forEach((watcher) => watcher())
        }
        this.stopWatching ??= this.deps.auth.getAccess().then((access) => {
            if (!access) {
                return () => {}
            }
            return listenForChanges({
                server: access.client.server,
                userId: access.userId,
                getToken: async () =>
                    (await this.deps.auth.getAccess())?.token ?? null,
                onChange: tell,
                onListening: tell,
            })
        })
        return () => {
            this.watchers.delete(onChange)
            if (this.watchers.size) {
                return
            }
            void this.stopWatching?.then((stop) => stop())
            this.stopWatching = undefined
        }
    }

    /** Asks again next time, for what may have changed elsewhere */
    forget() {
        this.kept.clear()
    }

    private async stored(collection: string, field: string, value: string) {
        return this.rows<{ key: unknown; data: any }>(collection, 'key,data', {
            [`data->>${field}`]: `eq.${value}`,
        })
    }

    /** How one of your own spaces is shared. Null before it has been */
    async spaceShare(spaceId: string): Promise<SpaceShare | null> {
        const [record] = await this.stored(
            'sharedListMetadata',
            'localId',
            `${listIdOf(spaceId)}`,
        )
        return record
            ? { id: record.data.remoteId, isPrivate: !!record.data.private }
            : null
    }

    /** Writes what the extension writes, so that both show the same */
    async setSpaceShare(
        spaceId: string,
        isPrivate: boolean,
    ): Promise<SpaceShare> {
        const localId = listIdOf(spaceId)
        const id =
            (await this.spaceShare(spaceId))?.id ??
            `sharedList-${crypto.randomUUID()}`
        await this.write([
            {
                collection: 'sharedListMetadata',
                key: localId,
                value: { localId, remoteId: id, private: isPrivate },
            },
        ])
        return { id, isPrivate }
    }

    /** The space of one's own standing for a shared one, owned or joined */
    async spaceForSharedList(listId: string): Promise<string | null> {
        const [record] = await this.stored(
            'sharedListMetadata',
            'remoteId',
            listId,
        )
        return record ? spaceIdOf(record.data.localId) : null
    }

    /** The key of the link which lets its holder read a list of one's own */
    async readerKey(listId: string): Promise<string> {
        const { client, token } = await this.deps.auth.requireAccess()
        const keys = await client.call<Array<{ key: string; role: number }>>(
            'get_list_keys',
            { p_list: listId },
            token,
        )
        return keys.find((k) => k.role === SharedListRoleID.Commenter)!.key
    }

    /**
     * Adds a page to a shared list, and to one's own library as memex.social
     * did. Through one's own space where there is one, from which the database
     * copies it to the shared list
     */
    async addToShared(listId: string, fullUrl: string): Promise<Entry> {
        const space = await this.spaceForSharedList(listId)
        if (!space) {
            const entry = await this.addToSharedList(listId, fullUrl)
            await this.addPage(ALL_PAGES_LIST, fullUrl)
            return entry
        }
        const added = await this.addPage(space, fullUrl)
        const { userId } = await this.deps.auth.requireAccess()
        const shared = (await this.sharedList(listId))?.entries.find(
            (e) =>
                e.creator === userId && e.normalizedUrl === added.normalizedUrl,
        )
        if (!shared) {
            throw new Error('You can no longer add to this space')
        }
        return { ...added, id: shared.id }
    }

    private async noteRecord(id: string) {
        // A shared note goes by its shared ID, a private one by a hash
        let localId: string | undefined
        if (isSharedNoteId(id)) {
            const [shared] = await this.stored(
                'sharedAnnotationMetadata',
                'remoteId',
                id,
            )
            localId = shared?.data.localId
        } else {
            localId = (await this.notes()).find((n) => n.id === id)?.localId
        }
        const [record] = localId
            ? await this.stored('annotations', 'url', localId)
            : []
        if (!record) {
            throw new Error('This note is no longer on the server')
        }
        return { ...record, localId: localId! }
    }

    async editNote(id: string, comment: string) {
        const { key, data } = await this.noteRecord(id)
        await this.write([
            {
                collection: 'annotations',
                key,
                value: { ...data, comment, lastEdited: Date.now() },
            },
        ])
    }

    /** With what refers to the note, as the extension removes those too */
    async deleteNote(id: string) {
        const { key, localId } = await this.noteRecord(id)
        const referring = await Promise.all(
            [
                ['annotListEntries', 'url'],
                ['annotationPrivacyLevels', 'annotation'],
                ['annotationBookmarks', 'url'],
                ['sharedAnnotationMetadata', 'localId'],
                ['tags', 'url'],
            ].map(async ([collection, field]) =>
                (await this.stored(collection, field, localId)).map((row) => ({
                    collection,
                    key: row.key,
                })),
            ),
        )
        await this.write([
            ...referring.flat(),
            { collection: 'annotations', key },
        ])
    }

    /**
     * As the extension stores one. In a shared list it is shown to that list
     * only, and needs the list to be one's own or joined
     */
    async addNote(
        pageUrl: string,
        comment: string,
        spaceId?: string,
        more: {
            /** The ID the caller already shows it under */
            id?: string
            body?: string
            selector?: object
            createdWhen?: number
        } = {},
    ) {
        const shared = !!spaceId && isSharedListId(spaceId)
        if (shared) {
            spaceId = (await this.spaceForSharedList(spaceId!)) ?? undefined
            if (!spaceId) {
                throw new Error('Only those who have joined can add notes here')
            }
        }
        const sharedId =
            more.id ??
            (shared ? `sharedAnnotation-${crypto.randomUUID()}` : undefined)
        const [page] = await this.stored('pages', 'url', pageUrl)
        const createdWhen = more.createdWhen ?? Date.now()
        const url = `${pageUrl}/#${createdWhen}`
        const changes: Parameters<ServerLibrary['write']>[0] = [
            {
                collection: 'annotations',
                key: url,
                value: {
                    url,
                    pageUrl,
                    pageTitle: page?.data.fullTitle ?? pageUrl,
                    comment,
                    body: more.body,
                    selector: more.selector,
                    createdWhen,
                    lastEdited: createdWhen,
                },
            },
        ]
        if (sharedId) {
            changes.push({
                collection: 'sharedAnnotationMetadata',
                key: url,
                value: { localId: url, remoteId: sharedId },
            })
        }
        if (shared) {
            // AnnotationPrivacyLevels.PROTECTED: only where it has been put
            changes.push({
                collection: 'annotationPrivacyLevels',
                key: [url],
                value: {
                    annotation: url,
                    privacyLevel: 0,
                    createdWhen,
                },
            })
        }
        if (spaceId && spaceId !== ALL_PAGES_LIST) {
            const listId = listIdOf(spaceId)
            changes.push({
                collection: 'annotListEntries',
                key: [listId, url],
                value: { listId, url, createdAt: createdWhen },
            })
        }
        await this.write(changes)
        return shared ? sharedId! : hashId('note-', url)
    }

    /** Others' spaces which one follows */
    followedSpaces() {
        return followedSharedLists(this.deps.auth)
    }

    async sharedList(id: string) {
        const { client, token } = await openAccess(
            this.deps.auth,
            this.deps.address,
        )
        return client.sharedList(id, token)
    }

    /**
     * The link to a page by itself, which anyone holding it can read. As in the
     * extension, it is a list holding only that page, and the latest one is
     * used again
     */
    async pageLink(fullUrl: string) {
        const url = normalizeUrl(fullUrl)
        const made = await this.stored(
            'followedListEntry',
            'normalizedPageUrl',
            url,
        )
        made.sort((a, b) => b.data.createdWhen - a.data.createdWhen)
        for (const { data } of made) {
            const [list] = await this.stored(
                'followedList',
                'sharedList',
                data.followedList,
            )
            if (list?.data.type !== 'page-link') {
                continue
            }
            const entries = (await this.sharedList(data.followedList))?.entries
            if (entries?.some((e) => e.id === data.sharedListEntry)) {
                return {
                    listId: data.followedList as string,
                    entryId: data.sharedListEntry as string,
                }
            }
        }

        const { userId } = await this.deps.auth.requireAccess()
        const now = Date.now()
        const listId = `sharedList-${crypto.randomUUID()}`
        const entryId = crypto.randomUUID()
        const name = createPageLinkListTitle(new Date(now))
        const [page] = await this.stored('pages', 'url', url)
        if (!page) {
            await this.addPage(ALL_PAGES_LIST, fullUrl)
        }
        await this.write([
            {
                collection: 'customLists',
                key: now,
                value: {
                    id: now,
                    name,
                    searchableName: name,
                    createdAt: now,
                    type: 'page-link',
                    isDeletable: true,
                    isNestable: true,
                },
            },
            {
                collection: 'pageListEntries',
                key: [now, url],
                value: { listId: now, pageUrl: url, fullUrl, createdAt: now },
            },
            {
                collection: 'sharedListMetadata',
                key: now,
                value: { localId: now, remoteId: listId, private: false },
            },
            {
                collection: 'followedList',
                key: listId,
                value: {
                    creator: userId,
                    name,
                    sharedList: listId,
                    type: 'page-link',
                },
            },
            {
                collection: 'followedListEntry',
                key: [listId, url],
                value: {
                    creator: userId,
                    followedList: listId,
                    normalizedPageUrl: url,
                    entryTitle: page?.data.fullTitle ?? url,
                    sharedListEntry: entryId,
                    hasAnnotationsFromOthers: false,
                    createdWhen: now,
                    updatedWhen: now,
                },
            },
        ])
        return { listId, entryId }
    }

    /** Who sent an invite link, if its key is a good one */
    async invitedBy(listId: string, key: string) {
        const { client, token } = await openAccess(
            this.deps.auth,
            this.deps.address,
        )
        return client.call<{ creator: string; title: string } | null>(
            'get_invite',
            { p_list: listId, p_key: key },
            token,
        )
    }

    /** False if the key in an invite link is no longer a good one */
    acceptInvite(listId: string, key: string) {
        return acceptListKey(this.deps.auth, listId, key)
    }

    /** What the signed in person may do with someone's list, if anything */
    async listRole(listId: string): Promise<SharedListRoleID | null> {
        const access = await this.deps.auth.getAccess().catch(() => null)
        return access
            ? access.client.call('list_role', { p_list: listId }, access.token)
            : null
    }

    /** Adds a page to someone else's list, for those invited to */
    private async addToSharedList(
        listId: string,
        fullUrl: string,
    ): Promise<Entry> {
        const { client, token } = await this.deps.auth.requireAccess()
        const url = normalizeUrl(fullUrl)
        const id = await client.call<string>(
            'add_list_entry',
            {
                p_list: listId,
                p_normalized_url: url,
                p_original_url: fullUrl,
                p_title: null,
            },
            token,
        )
        return {
            id,
            normalizedUrl: url,
            originalUrl: fullUrl,
            when: Date.now(),
            title: url,
        }
    }

    async sharedNote(id: string) {
        const { client, token } = await openAccess(
            this.deps.auth,
            this.deps.address,
        )
        return client.sharedNote(id, token)
    }

    /**
     * The replies to these notes, oldest first. Those on one's own notes are
     * read whether or not the note is shared
     */
    async replies(noteIds: string[]): Promise<NoteReply[]> {
        const wanted = new Set(noteIds.filter((id) => !isSharedNoteId(id)))
        const own = wanted.size
            ? (await this.notes()).filter((note) => wanted.has(note.id))
            : []
        const noteByUrl = new Map(own.map((n) => [n.localId, n.id]))
        const replies: NoteReply[] = []
        if (own.length) {
            const { client, token } = await this.deps.auth.requireAccess()
            const rows = await client.select<{
                id: string
                creator: string
                local_id: string
                content: string
                created_at: string
            }>(token, 'conversation_replies', {
                select: 'id,creator,local_id,content,created_at',
                local_id: inList([...noteByUrl.keys()]),
            })
            replies.push(
                ...rows.map((row) => ({
                    id: row.id,
                    noteId: noteByUrl.get(row.local_id)!,
                    creator: row.creator,
                    pageUrl: own.find((n) => n.localId === row.local_id)!
                        .pageUrl,
                    content: row.content,
                    createdWhen: Date.parse(row.created_at),
                })),
            )
        }
        const sharedIds = noteIds.filter(isSharedNoteId)
        if (sharedIds.length) {
            const found = await openAccess(
                this.deps.auth,
                this.deps.address,
            ).then(({ client, token }) => client.sharedNotes(sharedIds, token))
            const byId = new Map(found.map((item) => [item.note.id, item]))
            for (const noteId of sharedIds) {
                const item = byId.get(noteId)
                replies.push(
                    ...(item?.replies ?? []).map((reply) => ({
                        id: reply.id,
                        noteId,
                        creator: reply.creator,
                        pageUrl: item!.note.normalizedPageUrl,
                        content: reply.content,
                        createdWhen: Date.parse(reply.createdAt),
                    })),
                )
            }
        }
        return replies.sort((a, b) => a.createdWhen - b.createdWhen)
    }

    async addReply(noteId: string, content: string, spaceId?: string) {
        const { client, token } = await this.deps.auth.requireAccess()
        if (isSharedNoteId(noteId)) {
            return client.addReply(token, {
                noteId,
                content,
                listId: spaceId && isSharedListId(spaceId) ? spaceId : null,
            })
        }
        const { localId } = await this.noteRecord(noteId)
        return client.call<string>(
            'add_own_reply',
            { p_note_url: localId, p_content: content },
            token,
        )
    }

    async editReply(id: string, content: string) {
        const { client, token } = await this.deps.auth.requireAccess()
        await client.editReply(token, id, content)
    }

    async deleteReply(id: string) {
        const { client, token } = await this.deps.auth.requireAccess()
        await client.deleteReply(token, id)
    }

    /** The AI model chosen in the extension */
    async chosenModel(): Promise<string | null> {
        const [setting] = await this.stored(
            'settings',
            'key',
            'openAI.selectedModel',
        )
        return (setting?.data.value as string) ?? null
    }

    /** Saves an address into a space, without a copy or a title of the page */
    async addPage(spaceId: string, fullUrl: string): Promise<Entry> {
        const url = normalizeUrl(fullUrl)
        const { hostname } = new URL(fullUrl)
        const now = Date.now()
        const [page] = await this.stored('pages', 'url', url)
        const changes: Parameters<ServerLibrary['write']>[0] = [
            {
                collection: 'visits',
                key: [url, now],
                value: { url, time: now },
            },
        ]
        if (!page) {
            changes.push({
                collection: 'pages',
                key: url,
                value: {
                    url,
                    fullUrl,
                    fullTitle: url,
                    domain: hostname.split('.').slice(-2).join('.'),
                    hostname,
                },
            })
        }
        if (spaceId !== ALL_PAGES_LIST) {
            const listId = listIdOf(spaceId)
            changes.push({
                collection: 'pageListEntries',
                key: [listId, url],
                value: { listId, pageUrl: url, fullUrl, createdAt: now },
            })
        }
        await this.write(changes)
        const entry = (await this.entries(spaceId)).find(
            (e) => e.normalizedUrl === url,
        )!
        const [titled] = await this.titled([entry])
        return titled
    }

    async titled(entries: Entry[]): Promise<Entry[]> {
        const untitled = entries.filter((entry) => !entry.title)
        const pages = await this.rowsByUrl<{ url: string; fullTitle: string }>(
            'pages',
            'url',
            untitled.map((entry) => entry.normalizedUrl),
        )
        const titles = new Map(pages.map((p) => [p.url, p.fullTitle]))
        return entries.map((entry) => ({
            ...entry,
            title:
                entry.title ||
                titles.get(entry.normalizedUrl) ||
                entry.normalizedUrl,
        }))
    }

    /** Which notes are on which page, without what they say */
    notes(): Promise<Note[]> {
        return this.once('notes', async () => {
            const rows = await this.rows<Omit<Note, 'id'>>(
                'annotations',
                'localId:data->>url,pageUrl:data->>pageUrl,' +
                    'createdWhen:data->createdWhen',
            )
            return Promise.all(
                rows.map(async (note) => ({
                    ...note,
                    id: await hashId('note-', note.localId),
                })),
            )
        })
    }

    async noteBodies(ids: string[]) {
        const wanted = new Set(ids)
        const notes = (await this.notes()).filter((n) => wanted.has(n.id))
        const rows = await this.rowsByUrl<{
            url: string
            body?: string
            comment?: string
            selector?: object
        }>(
            'annotations',
            'url',
            notes.map((note) => note.localId),
        )
        const byUrl = new Map(rows.map((row) => [row.url, row]))
        return notes.map((note) => ({ ...note, ...byUrl.get(note.localId) }))
    }

    /** The page as it is now, fetched by the server */
    async livePage(url: string): Promise<{ url: string; html: string } | null> {
        const { client, token } = await openAccess(
            this.deps.auth,
            this.deps.address,
        )
        const response = await fetch(`${client.server.url}/functions/v1/page`, {
            method: 'POST',
            headers: {
                apikey: client.server.key,
                // Signed out there is none, and a made up one is refused
                ...(token && { Authorization: `Bearer ${token}` }),
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ url }),
        }).catch(() => null) // As when the server has no such function
        return response?.ok ? response.json() : null
    }

    async hasPageSnapshot(originalUrl: string): Promise<boolean> {
        const access = await this.deps.auth.getAccess()
        return (
            !!access &&
            (
                await access.client.pageVersionsOf(
                    access.token,
                    normalizeUrl(originalUrl),
                )
            ).length > 0
        )
    }

    /** The newest full copy the extension took of a page, if it took one */
    async pageSnapshot(originalUrl: string): Promise<PageArchive | null> {
        const access = await this.deps.auth.getAccess()
        if (!access) {
            return null
        }
        const { client, token } = access
        const [newest] = await client.pageVersionsOf(
            token,
            normalizeUrl(originalUrl),
        )
        const path =
            newest && (await client.pageVersionArchivePath(token, newest.id))
        return path ? unpackArchive(await client.download(token, path)) : null
    }

    /** The page's text as saved with it, without its styling */
    async pageCopy(originalUrl: string): Promise<string | null> {
        const access = await this.deps.auth.getAccess()
        if (!access) {
            return null
        }
        return savedHtml(
            access.client,
            access.token,
            access.userId,
            originalUrl,
        )
    }

    /** Whether a list of one's own shows its copies. Null for any other */
    async showsCopies(listId: string): Promise<boolean | null> {
        const access = await this.deps.auth.getAccess()
        return access
            ? access.client.call<boolean | null>(
                  'get_list_shows_copies',
                  { p_list: listId },
                  access.token,
              )
            : null
    }

    async setShowsCopies(listId: string, on: boolean) {
        const { client, token } = await this.deps.auth.requireAccess()
        await client.call(
            'set_list_shows_copies',
            { p_list: listId, p_on: on },
            token,
        )
    }

    /** Whether the owner lets a list show a copy of a page */
    async hasSharedCopy(listId: string, originalUrl: string): Promise<boolean> {
        const { client, token } = await openAccess(
            this.deps.auth,
            this.deps.address,
        )
        return !!(await client.call(
            'get_shared_copy',
            { p_list: listId, p_url: normalizeUrl(originalUrl) },
            token,
        ))
    }

    /** The owner's copy of a page in a shared list, if the owner lets it show */
    async sharedCopy(
        listId: string,
        originalUrl: string,
    ): Promise<{ archive: PageArchive } | { html: string } | null> {
        const { client, token } = await openAccess(
            this.deps.auth,
            this.deps.address,
        )
        const response = await fetch(
            `${client.server.url}/functions/v1/shared-copy`,
            {
                method: 'POST',
                headers: {
                    apikey: client.server.key,
                    ...(token && { Authorization: `Bearer ${token}` }),
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    listId,
                    url: normalizeUrl(originalUrl),
                }),
            },
        ).catch(() => null) // As when the server has no such function
        const found = response?.ok ? await response.json() : null
        if (!found?.url) {
            return null
        }
        const file = await fetch(found.url)
        if (!file.ok) {
            return null
        }
        return found.archive
            ? { archive: await unpackArchive(await file.blob()) }
            : { html: safeHtml(await file.text(), originalUrl) }
    }
}
