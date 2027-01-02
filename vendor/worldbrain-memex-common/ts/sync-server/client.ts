/**
 * The few Supabase calls the extension needs, over fetch.
 */
import { sha256 } from '../utils/sha256'

export interface ServerAddress {
    url: string
    /** The publishable (anon) key. Not a secret: the database enforces access */
    key: string
    /** Where its web app is, for links to what is shared */
    webUrl?: string
}

export interface ServerSession {
    userId: string
    email: string
    accessToken: string
    refreshToken: string
    expiresAt: number
}

export interface SharedNote {
    id: string
    creator: string
    normalizedPageUrl: string
    comment: string | null
    body: string | null
    selector: any
    createdAt: string
    replyCount?: number
}

export interface SharedList {
    list: {
        id: string
        creator: string
        title: string
        description: string | null
        updatedAt: string
    }
    entries: Array<{
        id: string
        creator: string
        normalizedUrl: string
        originalUrl: string
        title: string | null
        createdAt: string
    }>
    notes: SharedNote[]
}

export interface SharedReply {
    id: string
    creator: string
    listId: string | null
    content: string
    createdAt: string
}

export interface PageText {
    url: string
    text: string
}

export interface ServerRecord {
    /** Counts up per user, in the order changes reached the server */
    version: number
    collection: string
    key: any
    deleted: boolean
    data: any
    device_id: string
}

export interface ServerChange {
    /** Counts up per device, so that a repeated request changes nothing */
    sequence: number
    collection: string
    key: unknown
    operation: 'put' | 'delete'
    value?: unknown
    changedWhen: number
}

export class ServerError extends Error {
    constructor(
        message: string,
        readonly status: number,
        readonly code?: string,
        /** The answer as it came, which says more than the message does */
        readonly body = '',
    ) {
        super(message)
    }
}

/** Anything sent to another machine must be encrypted */
export function checkServerUrl(input: string): string {
    const url = new URL(input.trim())
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) {
        throw new Error('The server address must use https')
    }
    return url.origin + url.pathname.replace(/\/+$/, '')
}

/**
 * The server a web app shows, which it publishes as "server.json" beside itself.
 * Null where it publishes none, or cannot be reached
 */
export async function loadPublishedServer(
    webUrl: string,
    fetchFn: typeof fetch,
): Promise<{ url: string; key: string } | null> {
    try {
        const response = await fetchFn(`${webUrl}/server.json`, {
            cache: 'no-store',
            signal: AbortSignal.timeout(10000),
        })
        // A static server may answer a missing file with the app's own page
        if (
            !response.ok ||
            !response.headers.get('content-type')?.includes('json')
        ) {
            return null
        }
        const { url, key } = await response.json()
        return typeof url === 'string' && typeof key === 'string'
            ? { url, key }
            : null
    } catch {
        return null
    }
}

/** Only linked to, so a plain address on one's own network will do */
export function checkWebAppUrl(input: string): string {
    const url = new URL(input.trim())
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
        throw new Error('The web app address must start with http or https')
    }
    return url.origin + url.pathname.replace(/\/+$/, '')
}

/**
 * Storage answers 400 both for a file it does not have and for a sign-in which
 * has expired, so only its own "not found" means the file is gone
 */
export const isMissingFile = (err: any) =>
    err instanceof ServerError &&
    (err.status === 404 || /not_found|"404"/.test(err.body))

export interface PageVersionRow {
    id: string
    page_url: string
    text_hash: string
    captured_at: string
    title: string
    text: string
    archive_path: string
    archive_format: string
    archive_bytes: number
    change_note?: string | null
    alert?: boolean | null
}

/** Names files after what they hold, as URLs are too long or odd for paths */
export const mediaPath = async (userId: string, kind: string, id: string) =>
    `${userId}/${kind}/${await sha256(id)}`

export class SupabaseClient {
    constructor(
        readonly server: ServerAddress,
        private fetchFn: typeof fetch = (input, init) => fetch(input, init),
        private now: () => number = Date.now,
    ) {}

    private async request(
        path: string,
        token?: string,
        init: RequestInit = {},
    ) {
        const response = await this.fetchFn(this.server.url + path, {
            ...init,
            headers: {
                apikey: this.server.key,
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
                ...init.headers,
            },
        })
        if (response.ok) {
            return response
        }
        const body = init.method === 'HEAD' ? '' : await response.text()
        let error: any
        try {
            error = JSON.parse(body)
        } catch {}
        throw new ServerError(
            error?.msg ??
                error?.message ??
                error?.error_description ??
                `Server answered ${response.status}`,
            response.status,
            error?.error_code ?? error?.code,
            body,
        )
    }

    /** A request answered with JSON, or with nothing */
    private async json(path: string, token?: string, init?: RequestInit) {
        const text = await (await this.request(path, token, init)).text()
        return text ? JSON.parse(text) : null
    }

    private post(path: string, body: object, token?: string) {
        return this.json(path, token, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        })
    }

    private rpc(name: string, params: object, token: string) {
        return this.post(`/rest/v1/rpc/${name}`, params, token)
    }

    /** Calls a database function, without a token if it is open to anyone */
    call<Result>(
        name: string,
        params: object,
        token?: string,
    ): Promise<Result> {
        return this.post(`/rest/v1/rpc/${name}`, params, token)
    }

    /**
     * The addresses of one's own pages matching a query, which may also abort.
     * See supabase/functions/search
     */
    searchPages(
        token: string,
        query: string,
        signal?: AbortSignal,
    ): Promise<string[]> {
        return this.json('/functions/v1/search', token, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query }),
            signal,
        })
    }

    /** A note by its shared ID, with its replies. Open to anyone with the ID */
    sharedNote(noteId: string, token?: string) {
        return this.call<{ note: SharedNote; replies: SharedReply[] } | null>(
            'get_shared_note',
            { p_note: noteId },
            token,
        )
    }

    /** Several notes by their shared IDs, in one request. */
    sharedNotes(noteIds: string[], token?: string) {
        return this.call<
            Array<{
                note: SharedNote
                replies: SharedReply[]
            }>
        >('get_shared_notes', { p_notes: noteIds }, token)
    }

    /** A list by its shared ID, with its pages and notes. As open as a note */
    sharedList(listId: string, token?: string) {
        return this.call<SharedList | null>(
            'get_shared_list',
            { p_list: listId },
            token,
        )
    }

    addReply(
        token: string,
        reply: { noteId: string; content: string; listId: string | null },
    ) {
        return this.call<string>(
            'add_reply',
            {
                p_note: reply.noteId,
                p_content: reply.content,
                p_list: reply.listId,
            },
            token,
        )
    }

    async editReply(token: string, replyId: string, content: string) {
        await this.call(
            'edit_reply',
            { p_reply: replyId, p_content: content },
            token,
        )
    }

    async deleteReply(token: string, replyId: string) {
        await this.call('delete_reply', { p_reply: replyId }, token)
    }

    /** Rows of a table which the signed-in user may read */
    select<Row>(
        token: string,
        table: string,
        query: { [name: string]: string },
    ): Promise<Row[]> {
        return this.json(
            `/rest/v1/${table}?${new URLSearchParams(query)}`,
            token,
        )
    }

    private toSession(result: any): ServerSession {
        if (!result?.access_token) {
            throw new Error(
                'Check your email to confirm the account, then sign in',
            )
        }
        return {
            userId: result.user.id,
            email: result.user.email,
            accessToken: result.access_token,
            refreshToken: result.refresh_token,
            expiresAt: this.now() + result.expires_in * 1000,
        }
    }

    async signIn(email: string, password: string) {
        return this.toSession(
            await this.post('/auth/v1/token?grant_type=password', {
                email,
                password,
            }),
        )
    }

    async signUp(email: string, password: string) {
        return this.toSession(
            await this.post('/auth/v1/signup', { email, password }),
        )
    }

    async refresh(session: ServerSession) {
        return this.toSession(
            await this.post('/auth/v1/token?grant_type=refresh_token', {
                refresh_token: session.refreshToken,
            }),
        )
    }

    /** A one-time code which signs this user in elsewhere */
    async loginToken(token: string): Promise<string> {
        return (await this.post('/functions/v1/login-token', {}, token)).token
    }

    /** Fails once the account has gone, though its token has yet to expire */
    getUser(token: string) {
        return this.json('/auth/v1/user', token)
    }

    /** The account signed in, with all the server holds for it */
    deleteAccount(token: string) {
        return this.post('/functions/v1/delete-account', {}, token)
    }

    async signInWithToken(code: string) {
        return this.toSession(
            await this.post('/auth/v1/verify', {
                type: 'magiclink',
                token_hash: code,
            }),
        )
    }

    resetPassword(email: string) {
        return this.post('/auth/v1/recover', { email })
    }

    /** Returns the last change sequence the server has from this device */
    async registerDevice(
        token: string,
        deviceId: string,
        name?: string,
    ): Promise<number> {
        await this.rpc(
            'register_device',
            { p_device: deviceId, p_name: name },
            token,
        )
        const rows = await this.json(
            `/rest/v1/devices?select=last_seq&id=eq.${deviceId}`,
            token,
        )
        return Number(rows[0].last_seq)
    }

    async push(
        token: string,
        params: {
            deviceId: string
            schemaVersion: string
            changes: ServerChange[]
        },
    ): Promise<number> {
        const accepted = await this.rpc(
            'sync_push',
            {
                p_device: params.deviceId,
                p_schema_version: params.schemaVersion,
                p_changes: params.changes,
            },
            token,
        )
        return Number(accepted)
    }

    /**
     * The server copies what a space just shared holds a part at a time: asks
     * for parts until none is left
     */
    async finishSharing(token: string) {
        let size = 500
        while (true) {
            try {
                const left = await this.rpc(
                    'share_continue',
                    { p_size: size },
                    token,
                )
                if (!(Number(left) > 0)) {
                    return
                }
            } catch (err) {
                // A server not yet migrated copies it all as changes arrive
                if (err instanceof ServerError && err.code === 'PGRST202') {
                    return
                }
                // Nothing of the part was kept: a smaller one may be in time
                if (size === 1 || !err.message.includes('statement timeout')) {
                    throw err
                }
                size = Math.floor(size / 2)
            }
        }
    }

    /**
     * Sends new changes as this device, numbering them after those the server
     * has. Callers must not overlap for one device, or changes are ignored
     */
    async pushNew(
        token: string,
        params: {
            deviceId: string
            schemaVersion: string
            changes: Omit<ServerChange, 'sequence'>[]
        },
    ) {
        // Named as one which only writes: deletions do not wait for it
        const after = await this.registerDevice(token, params.deviceId, 'web')
        await this.push(token, {
            ...params,
            changes: params.changes.map((change, i) => ({
                ...change,
                sequence: after + i + 1,
            })),
        })
        // The changes are saved: failing now would have them made again. What
        // is left is copied after a later push
        await this.finishSharing(token).catch((err) => console.error(err))
    }

    /** Changes after the given version, oldest first */
    pull(token: string, after: number, limit: number): Promise<ServerRecord[]> {
        return this.rpc('sync_pull', { p_after: after, p_limit: limit }, token)
    }

    /** Says how far this device has applied, so the server can forget */
    acknowledge(token: string, deviceId: string, version: number) {
        return this.rpc(
            'sync_acknowledge',
            { p_device: deviceId, p_version: version },
            token,
        )
    }

    pushTexts(token: string, texts: PageText[]) {
        return this.rpc('sync_push_texts', { p_texts: texts }, token)
    }

    pageTexts(
        token: string,
        urls: string[],
    ): Promise<{ page_url: string; text: string }[]> {
        return this.rpc('sync_page_texts', { p_urls: urls }, token)
    }

    /** How many changes by other devices come after a place in the history */
    async countChanges(token: string, after: number, deviceId: string) {
        const response = await this.request(
            `/rest/v1/records?select=version&version=gt.${after}` +
                `&device_id=neq.${deviceId}`,
            token,
            { method: 'HEAD', headers: { Prefer: 'count=exact' } },
        )
        return Number(response.headers.get('content-range')?.split('/')[1] ?? 0)
    }

    /** The records of files the server holds, a page at a time */
    files(
        token: string,
        after: number,
        limit: number,
    ): Promise<Pick<ServerRecord, 'version' | 'key' | 'data'>[]> {
        return this.json(
            '/rest/v1/records?select=version,key,data' +
                `&collection=eq.:media&deleted=is.false&version=gt.${after}` +
                `&order=version&limit=${limit}`,
            token,
        )
    }

    /** The user's records of one kind, without those deleted */
    records<Row>(
        token: string,
        collection: string,
        query: { [name: string]: string },
    ): Promise<Row[]> {
        const params = new URLSearchParams({
            collection: `eq.${collection}`,
            deleted: 'is.false',
            ...query,
        })
        return this.json(`/rest/v1/records?${params}`, token)
    }

    /** The text of the user's pages, for those which have any */
    selectPageTexts<Row>(
        token: string,
        query: { [name: string]: string },
    ): Promise<Row[]> {
        const params = new URLSearchParams(query)
        return this.json(`/rest/v1/page_texts?${params}`, token)
    }

    /** Versions never change, so one which is there already is left */
    async addPageVersion(token: string, row: PageVersionRow) {
        try {
            await this.post('/rest/v1/page_versions', row, token)
        } catch (err) {
            if (!(err instanceof ServerError && err.status === 409)) {
                throw err
            }
        }
    }

    private async pageVersions<Row>(
        token: string,
        select: string,
        filter: string,
        method?: 'DELETE',
    ): Promise<Row[]> {
        const rows = await this.json(
            `/rest/v1/page_versions?select=${select}&${filter}`,
            token,
            method && {
                method,
                headers: { Prefer: 'return=representation' },
            },
        )
        return rows ?? []
    }

    private ofPage(pageUrl: string) {
        return `page_url=eq.${encodeURIComponent(pageUrl)}`
    }

    async pageVersionArchivePath(token: string, id: string) {
        const [row] = await this.pageVersions<{ archive_path: string }>(
            token,
            'archive_path',
            `id=eq.${id}`,
        )
        return row?.archive_path
    }

    /** Newest first */
    pageVersionsOf(token: string, pageUrl: string) {
        return this.pageVersions<{ id: string; captured_at: string }>(
            token,
            'id,captured_at',
            `${this.ofPage(pageUrl)}&order=captured_at.desc`,
        )
    }

    /** As pageVersionsOf, with each version's text */
    pageVersionTexts(token: string, pageUrl: string) {
        return this.pageVersions<{ id: string; text: string }>(
            token,
            'id,text',
            this.ofPage(pageUrl),
        )
    }

    /**
     * The files go first: the rows are what name them, so a failure at either
     * step leaves something to try again with
     */
    private async removeVersionsWhere(token: string, filter: string) {
        const rows = await this.pageVersions<{
            id: string
            archive_path: string
        }>(token, 'id,archive_path', filter)
        if (!rows.length) {
            return
        }
        await this.removeFiles(
            token,
            rows.map((row) => row.archive_path),
        )
        // By ID, so that a version added meanwhile keeps its row
        for (const { id } of rows) {
            await this.pageVersions(
                token,
                'id',
                `id=eq.${encodeURIComponent(id)}`,
                'DELETE',
            )
        }
    }

    /** Every version the account holds, apart from the archives */
    async pageVersionIds(token: string) {
        const ids: string[] = []
        while (true) {
            const rows = await this.pageVersions<{ id: string }>(
                token,
                'id',
                `order=id&limit=1000&offset=${ids.length}`,
            )
            if (!rows.length) {
                return ids
            }
            ids.push(...rows.map((row) => row.id))
        }
    }

    /** Of these, those deleted from the account. Not too many at once */
    async deletedPageVersionIds(token: string, ids: string[]) {
        const rows = await this.json(
            `/rest/v1/page_version_deletions?select=id&id=in.(${ids.join(',')})`,
            token,
        )
        return ((rows ?? []) as Array<{ id: string }>).map((row) => row.id)
    }

    /** Without their files. The ids go in the address, so not too many */
    pageVersionsById(token: string, ids: string[]) {
        return this.pageVersions<
            Omit<PageVersionRow, 'archive_path' | 'archive_format'>
        >(
            token,
            'id,page_url,text_hash,captured_at,title,text,change_note,alert',
            `id=in.(${ids.join(',')})`,
        )
    }

    async allPageVersions(token: string) {
        const all: Omit<PageVersionRow, 'archive_path' | 'archive_format'>[] =
            []
        while (true) {
            const rows = await this.pageVersions<(typeof all)[number]>(
                token,
                'id,page_url,text_hash,captured_at,title,text,change_note,alert',
                `order=id&limit=1000&offset=${all.length}`,
            )
            if (!rows.length) {
                return all
            }
            all.push(...rows)
        }
    }

    /** Deletes one version and its archive */
    removePageVersion(token: string, id: string) {
        return this.removeVersionsWhere(
            token,
            `id=eq.${encodeURIComponent(id)}`,
        )
    }

    /** Deletes pages' versions and their archives */
    async removePageVersions(token: string, pageUrls: string[]) {
        for (const url of pageUrls) {
            await this.removeVersionsWhere(token, this.ofPage(url))
        }
    }

    async upload(
        token: string,
        path: string,
        content: Blob | string,
        contentType: string,
    ) {
        await this.request(`/storage/v1/object/media/${path}`, token, {
            method: 'POST',
            headers: { 'content-type': contentType, 'x-upsert': 'true' },
            body: content,
        })
    }

    async download(token: string, path: string): Promise<Blob> {
        const response = await this.request(
            `/storage/v1/object/authenticated/media/${path}`,
            token,
            { method: 'GET' },
        )
        return response.blob()
    }

    /** A link which works without signing in, or null if there is no file */
    async link(token: string, path: string, seconds: number) {
        try {
            const { signedURL } = await this.post(
                `/storage/v1/object/sign/media/${path}`,
                { expiresIn: seconds },
                token,
            )
            return `${this.server.url}/storage/v1${signedURL}`
        } catch (err) {
            if (isMissingFile(err)) {
                return null
            }
            throw err
        }
    }

    async removeFiles(token: string, paths: string[]) {
        await this.request('/storage/v1/object/media', token, {
            method: 'DELETE',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ prefixes: paths }),
        })
    }
}
