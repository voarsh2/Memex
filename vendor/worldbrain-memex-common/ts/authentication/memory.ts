import type {
    AuthService,
    AuthenticatedUser,
    AuthServiceEvents,
    RegistrationResult,
    AuthProviderType,
} from './types'
import { EventEmitter } from 'events'
import type TypedEventEmitter from 'typed-emitter'
import { TEST_USER } from './dev'

export class MemoryAuthService implements AuthService {
    public events = new EventEmitter() as TypedEventEmitter<AuthServiceEvents>

    protected currentUser: AuthenticatedUser | null = null

    waitForAuthReady(): Promise<void> {
        return Promise.resolve()
    }

    setUser(user: AuthenticatedUser | null) {
        this.currentUser = user
        this.events.emit('changed', { user })
    }

    async getCurrentUser(): Promise<AuthenticatedUser | null> {
        return this.currentUser
    }

    async getCurrentToken() {
        return this.generateLoginToken()
    }

    async registerWithEmailAndPassword(
        email: string,
        password: string,
    ): Promise<{ result: RegistrationResult }> {
        await this.loginWithEmailAndPassword(email, password)
        return {
            result: {
                status: 'registered-and-authenticated',
            },
        }
    }

    async generateLoginToken() {
        return {
            token: JSON.stringify({
                authMockToken: true,
                user: this.currentUser,
            }),
        }
    }

    async loginWithToken(token: string) {
        const parsed = JSON.parse(token)
        if (!parsed.authMockToken) {
            throw new Error(`Tried to log in with invalid token: ` + token)
        }
        this.setUser(parsed.user)
    }

    async getJWTTokenForFeatureBase() {
        return { token: '' }
    }

    async loginWithEmailAndPassword(email: string, password: string) {
        if (password !== 'password') {
            throw new Error(
                `Tried to log in with invalid password (use 'password'): ` +
                    password,
            )
        }

        this.setUser({
            ...TEST_USER,
            email,
            id: email,
        })
    }

    async loginWithProvider(provider: AuthProviderType) {
        const email = `user@${provider}.com`
        this.setUser({
            ...TEST_USER,
            email,
            id: email,
        })
    }

    async signupWithEmailAndPassword(email: string, password: string) {
        if (password !== 'password') {
            throw new Error(
                `Tried to sign up with invalid password (use 'password'): ` +
                    password,
            )
        }

        this.setUser({
            ...TEST_USER,
            email,
            id: email,
        })
    }

    async refreshUserInfo(): Promise<void> {}

    signOut() {
        this.setUser(null)
    }

    resetPassword(email: string): Promise<void> {
        throw new Error(
            `Resetting passwords is not implemented yet in memory auth service`,
        )
    }
}
