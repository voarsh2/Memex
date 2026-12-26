/**
 * The few Supabase calls the extension needs, over fetch.
 */
import { sha256 } from '../utils/sha256'

export interface ServerAddress {
    url: string
    /** The publishable (anon) key. Not a secret: the database enforces access */
    key: string
}

export interface ServerSession {
    userId: string
    email: string
    accessToken: string
    refreshToken: string
    expiresAt: number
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

    resetPassword(email: string) {
        return this.post('/auth/v1/recover', { email })
    }

    /** Returns the last change sequence the server has from this device */
    async registerDevice(token: string, deviceId: string): Promise<number> {
        await this.rpc('register_device', { p_device: deviceId }, token)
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

    /** Changes after the given version, oldest first */
    pull(token: string, after: number, limit: number): Promise<ServerRecord[]> {
        return this.rpc('sync_pull', { p_after: after, p_limit: limit }, token)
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

    private async removeVersionsWhere(token: string, filter: string) {
        const rows = await this.pageVersions<{ archive_path: string }>(
            token,
            'archive_path',
            filter,
            'DELETE',
        )
        return rows.map((row) => row.archive_path)
    }

    /** Deletes one version, returning where its archive is */
    removePageVersion(token: string, id: string) {
        return this.removeVersionsWhere(token, `id=eq.${id}`)
    }

    /** Deletes pages' versions, returning where their archives are */
    async removePageVersions(token: string, pageUrls: string[]) {
        const paths: string[] = []
        for (const url of pageUrls) {
            paths.push(
                ...(await this.removeVersionsWhere(token, this.ofPage(url))),
            )
        }
        return paths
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
