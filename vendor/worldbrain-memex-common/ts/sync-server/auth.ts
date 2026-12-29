/**
 * Accounts on the user's own Supabase, behind the interface the extension
 * already uses for signing in, so that its sign-in and account screens work.
 */
import { EventEmitter } from 'events'
import type TypedEventEmitter from 'typed-emitter'
import type {
    AuthenticatedUser,
    AuthService,
    AuthServiceEvents,
    RegistrationResult,
} from '../authentication/types'
import type { ServerStateStore } from './store'
import {
    checkServerUrl,
    checkWebAppUrl,
    loadPublishedServer,
    ServerError,
    SupabaseClient,
} from './client'
import type { ServerSession } from './client'

export interface ServerAccess {
    client: SupabaseClient
    userId: string
    token: string
}

const toUser = (session: ServerSession): AuthenticatedUser => ({
    id: session.userId,
    email: session.email,
    displayName: null,
    emailVerified: true,
})

/** The session or account refused, rather than a server busy or broken */
const isRefusal = (err: unknown) =>
    err instanceof ServerError && [400, 401, 403, 404].includes(err.status)

export class SupabaseAuthService implements AuthService {
    events = new EventEmitter() as TypedEventEmitter<AuthServiceEvents>
    private refreshing: Promise<ServerSession> | null = null

    constructor(
        private deps: {
            store: ServerStateStore
            fetch?: typeof fetch
            now?: () => number
        },
    ) {}

    private now = () => this.deps.now?.() ?? Date.now()

    private async client() {
        const { server } = await this.deps.store.load()
        if (!server) {
            throw new Error('Set your sync server in Settings first')
        }
        return new SupabaseClient(server, this.deps.fetch, this.now)
    }

    /**
     * A web app says which server it shows, so its address is enough. That wins
     * over what was typed, as one sign-in for both needs one server.
     * Changing servers signs out, as accounts belong to one server
     */
    async setServer(input: { url: string; key: string; webUrl?: string }) {
        const webUrl = input.webUrl?.trim()
            ? checkWebAppUrl(input.webUrl)
            : undefined
        const fetchFn = this.deps.fetch ?? fetch
        const published = webUrl
            ? await loadPublishedServer(webUrl, fetchFn)
            : null
        const { url, key } = published ?? input
        if (!url.trim() || !key.trim()) {
            throw new Error(
                webUrl
                    ? 'That web app gave no server details: enter the server address and key too'
                    : 'Enter your web app address, or the server address and key',
            )
        }
        const server = {
            url: checkServerUrl(url),
            key: key.trim(),
            ...(webUrl ? { webUrl } : {}),
        }
        const before = await this.deps.store.load()
        const same =
            before.server?.url === server.url &&
            before.server?.key === server.key
        if (same) {
            // The web app's address has nothing to do with who is signed in
            if (before.server?.webUrl !== server.webUrl) {
                await this.deps.store.update((state) => ({ ...state, server }))
            }
            return
        }
        await this.deps.store.update(() => ({ server }))
        if (before.session) {
            this.events.emit('changed', { user: null })
        }
    }

    async getCurrentUser() {
        const { session } = await this.deps.store.load()
        return session ? toUser(session) : null
    }

    waitForAuthReady = async () => {}

    /**
     * Says who is signed in, as Firebase did each time the extension started.
     * The sync engine and the account screens resume on hearing it
     */
    async announce() {
        this.events.emit('changed', { user: await this.getCurrentUser() })
    }

    private async startSession(session: ServerSession) {
        await this.deps.store.update(({ server }) => ({ server, session }))
        const user = toUser(session)
        this.events.emit('changed', { user })
        this.events.emit('loginSuccess', { user })
    }

    async loginWithEmailAndPassword(email: string, password: string) {
        const client = await this.client()
        try {
            await this.startSession(await client.signIn(email, password))
        } catch (err) {
            // The codes the sign-in screen has messages for
            if (err.code === 'invalid_credentials') {
                err.code = 'auth/wrong-password'
            }
            throw err
        }
    }

    async registerWithEmailAndPassword(
        email: string,
        password: string,
    ): Promise<{ result: RegistrationResult }> {
        try {
            const client = await this.client()
            await this.startSession(await client.signUp(email, password))
            return { result: { status: 'registered-and-authenticated' } }
        } catch (err) {
            const reasons = {
                user_already_exists: 'email-exists' as const,
                weak_password: 'weak-password' as const,
                email_address_invalid: 'invalid-email' as const,
            }
            return {
                result: {
                    status: 'error',
                    reason: reasons[err.code] ?? 'unknown',
                    internalReason: err.message,
                },
            }
        }
    }

    /** What is needed to talk to the server, or null when signed out */
    async getAccess(): Promise<ServerAccess | null> {
        const state = await this.deps.store.load()
        if (!state.session) {
            return null
        }
        const client = await this.client()
        let session = state.session
        if (session.expiresAt < this.now() + 60_000) {
            // The server accepts a refresh token once, so share the request
            this.refreshing ??= this.refresh(client, session).finally(
                () => (this.refreshing = null),
            )
            session = await this.refreshing
        }
        return { client, userId: session.userId, token: session.accessToken }
    }

    /** As getAccess, for what cannot be done signed out */
    async requireAccess(): Promise<ServerAccess> {
        const access = await this.getAccess()
        if (!access) {
            throw new Error('Not signed in')
        }
        return access
    }

    private async refresh(client: SupabaseClient, session: ServerSession) {
        try {
            const next = await client.refresh(session)
            await this.deps.store.update((state) => ({
                ...state,
                session: state.session && next,
            }))
            return next
        } catch (err) {
            // Refused rather than unreachable: the user has to sign in again
            if (isRefusal(err)) {
                await this.clearSession()
            }
            throw err
        }
    }

    private async clearSession(signedOutAt?: number) {
        await this.deps.store.update(({ server }) => ({
            server,
            ...(signedOutAt ? { signedOutAt } : {}),
        }))
        this.events.emit('changed', { user: null })
    }

    signOut() {
        // Noted, so that the web app signs out too
        return this.clearSession(this.now())
    }

    /**
     * False once the server says the account signed in is no more, as after it
     * is deleted from another device. A refused session says nothing of that
     */
    async accountExists() {
        try {
            const access = await this.getAccess()
            await access?.client.getUser(access.token)
        } catch (err) {
            return !(
                err instanceof ServerError && err.code === 'user_not_found'
            )
        }
        return true
    }

    /** Removes the account from the server, and signs out */
    async deleteAccount() {
        const { client, token } = await this.requireAccess()
        await client.deleteAccount(token)
        await this.clearSession()
    }

    async resetPassword(email: string) {
        await (await this.client()).resetPassword(email)
    }

    async getCurrentToken() {
        return { token: (await this.getAccess())?.token ?? null }
    }

    refreshUserInfo = async () => {}

    /** For the web app, or the extension, to sign in as the same user */
    generateLoginToken = async () => {
        const access = await this.getAccess()
        return {
            token: access ? await access.client.loginToken(access.token) : '',
        }
    }

    getJWTTokenForFeatureBase = async () => ({ token: '' })

    async loginWithToken(code: string): Promise<void> {
        const client = await this.client()
        await this.startSession(await client.signInWithToken(code))
    }

    async loginWithProvider(): Promise<void> {
        throw new Error('Signing in with another service is not supported')
    }
}
