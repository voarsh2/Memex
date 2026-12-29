import type { ServerAddress } from '@worldbrain/memex-common/ts/sync-server/client'
import type { SupabaseAuthService } from '@worldbrain/memex-common/ts/sync-server/auth'
import type {
    User,
    UserReference,
} from '@worldbrain/memex-common/ts/web-interface/types/users'
import type { Storage } from '../../storage/types'
import { AuthServiceBase } from './base'
import { SIGNED_IN_AT_KEY, SIGNED_OUT_KEY } from './extension-bridge'
import type {
    AuthLoginFlow,
    AuthMethod,
    EmailPasswordCredentials,
    LoginResult,
    RegistrationResult,
} from './types'

/**
 * Signing in to the user's own Supabase, with the account and the code the
 * extension uses
 */
export default class ServerAuthService extends AuthServiceBase {
    private user: { id: string; user: User } | null = null
    private ready: Promise<void>

    constructor(
        private options: {
            server: SupabaseAuthService
            storage: Storage
            address: ServerAddress
        },
    ) {
        super()
        this.ready = this.restore()
    }

    /** Takes up the session kept from before, if there is one */
    private async restore() {
        await this.options.server.setServer(this.options.address)
        const session = await this.options.server.getCurrentUser()
        if (session) {
            await this.signedIn(session.id, session.email!)
        }
    }

    private async signedIn(id: string, email: string) {
        const reference: UserReference = { type: 'user-reference', id }
        const user = await this.options.storage.serverModules.users.ensureUser(
            { displayName: email.split('@')[0] },
            reference,
        )
        this.user = { id, user }
        this.events.emit('changed', user)
    }

    isLoggedIn() {
        return this.user !== null
    }

    async loginWithEmailPassword(
        options: EmailPasswordCredentials,
    ): Promise<{ result: LoginResult }> {
        try {
            await this.options.server.loginWithEmailAndPassword(
                options.email,
                options.password,
            )
        } catch (err) {
            const reason =
                err.code === 'auth/wrong-password'
                    ? 'wrong-password'
                    : 'unknown'
            return { result: { status: 'error', reason } }
        }
        await this.takeUpSession()
        return { result: { status: 'authenticated' } }
    }

    private async takeUpSession() {
        window.localStorage.removeItem(SIGNED_OUT_KEY)
        const user = (await this.options.server.getCurrentUser())!
        window.localStorage.setItem(SIGNED_IN_AT_KEY, String(Date.now()))
        await this.signedIn(user.id, user.email!)
    }

    async registerWithEmailPassword(
        options: EmailPasswordCredentials,
    ): Promise<{ result: RegistrationResult }> {
        const result = await this.options.server.registerWithEmailAndPassword(
            options.email,
            options.password,
        )
        if (result.result.status === 'registered-and-authenticated') {
            await this.takeUpSession()
        }
        return result
    }

    async loginWithProvider(): Promise<{ result: LoginResult }> {
        return { result: { status: 'error', reason: 'unknown' } }
    }

    /** Signs in with a code from the extension */
    async loginWithToken(code: string): Promise<{ result: LoginResult }> {
        await this.options.server.loginWithToken(code)
        await this.takeUpSession()
        return { result: { status: 'authenticated' } }
    }

    async generateLoginToken() {
        return this.options.server.generateLoginToken()
    }

    /** Email and password only, which the sign-in form always offers */
    getSupportedMethods(): AuthMethod[] {
        return []
    }

    getLoginFlow(): AuthLoginFlow | null {
        return null
    }

    /** Logging out of the extension logs out here too, if signed in before */
    async leaveIfSignedOutSince(signedOutAt?: number) {
        const since = Number(window.localStorage.getItem(SIGNED_IN_AT_KEY))
        if (!signedOutAt || !this.user || signedOutAt <= since) {
            return false
        }
        await this.options.server.signOut()
        // Stays on the page, which may be where one is about to log in again
        window.location.reload()
        return true
    }

    /** Signs out, without keeping the extension from signing back in */
    async leaveIfAccountGone() {
        if (await this.options.server.accountExists()) {
            return false
        }
        await this.options.server.signOut()
        window.location.assign('/')
        return true
    }

    /** Set where there is an extension to log out along with this app */
    logoutExtension?: () => Promise<unknown>

    /** Set by logout(), and stays so as the page is left */
    loggingOut = false

    // TODO: Review whether logging out should be shared. Logging out here logs
    // the extension out, and the other way round (leaveIfSignedOutSince). It is
    // mostly convenience for now, and may well be unwanted coupling
    async logout() {
        this.loggingOut = true
        await this.logoutExtension?.()
        window.localStorage.setItem(SIGNED_OUT_KEY, 'true')
        await this.options.server.signOut()
        // The library is in this page's memory: leaving it drops it
        window.location.assign('/')
    }

    getCurrentUser() {
        return this.user?.user ?? null
    }

    getCurrentUserReference(): UserReference | null {
        return this.user ? { type: 'user-reference', id: this.user.id } : null
    }

    getCurrentUserEmail() {
        return this.user?.user.displayName ?? null
    }

    getCurrentUserData(): null {
        return null
    }

    async refreshCurrentUser() {}
    sendPasswordResetEmailProcess(email: string) {}
    async changeEmailAddressonFirebase() {}

    waitForAuthReady() {
        return this.ready
    }

    async waitForAuthSync() {}
}
