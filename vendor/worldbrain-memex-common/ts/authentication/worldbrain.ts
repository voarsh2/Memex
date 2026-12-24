import type {
    User,
    createUserWithEmailAndPassword,
    signInWithCustomToken,
    signInWithEmailAndPassword,
    sendPasswordResetEmail,
    getAuth,
} from 'firebase/auth'
import type { getFunctions, httpsCallable } from 'firebase/functions'
import type { FirebaseError } from 'firebase/app'
import { EventEmitter } from 'events'
import type TypedEventEmitter from 'typed-emitter'
import type {
    LoginHooks,
    AuthService,
    AuthenticatedUser,
    AuthServiceEvents,
    RegistrationResult,
    AuthProviderType,
} from './types'

export interface AuthFirebaseDeps {
    getAuth: typeof getAuth
    getFunctions: typeof getFunctions
    httpsCallable: typeof httpsCallable
    signInWithCustomToken: typeof signInWithCustomToken
    sendPasswordResetEmail: typeof sendPasswordResetEmail
    signInWithEmailAndPassword: typeof signInWithEmailAndPassword
    createUserWithEmailAndPassword: typeof createUserWithEmailAndPassword
    signInViaProvider?: (
        providerType: AuthProviderType,
    ) => Promise<{ user: User }>
}

const reshapeFBUser = (user: User): AuthenticatedUser => ({
    id: user.uid,
    displayName: user.displayName,
    email: user.email,
    emailVerified: user.emailVerified,
    provider: user.providerData[0]?.providerId,
    creationTime: user.metadata.creationTime,
})

export class WorldbrainAuthService implements AuthService {
    public events = new EventEmitter() as TypedEventEmitter<AuthServiceEvents>

    constructor(
        public deps: {
            firebase: AuthFirebaseDeps
        } & LoginHooks,
    ) {
        deps.firebase.getAuth().onAuthStateChanged((firebaseUser) => {
            const user = this._getUserFromFirebaseUser(firebaseUser)
            this.events.emit('changed', { user })
        })
    }

    waitForAuthReady(): Promise<void> {
        return this._waitForCurrentUser(10000).then()
    }

    async getCurrentUser() {
        const auth = this.deps.firebase.getAuth()
        await auth.authStateReady?.()
        return this._getUserFromFirebaseUser(auth.currentUser)
    }

    async getCurrentToken(): Promise<{ token: string | null }> {
        const user = this.deps.firebase.getAuth().currentUser

        if (!user) {
            return { token: null }
        }

        return { token: await user.getIdToken() }
    }

    // TODO: Why is this needed?
    async _waitForCurrentUser(ms: number): Promise<User | null> {
        let unsubscribe: () => void

        const currentUser = new Promise<User | null>((resolve, reject) => {
            unsubscribe = this.deps.firebase
                .getAuth()
                .onAuthStateChanged(async (firebaseUser) => {
                    if (!firebaseUser) {
                        return resolve(null)
                    }
                    unsubscribe()
                    resolve(firebaseUser)
                })
        })
        const timeout = new Promise<null>((resolve) =>
            setTimeout(() => {
                unsubscribe()
                resolve(null)
            }, ms),
        )

        return Promise.race([currentUser, timeout])
    }

    async refreshUserInfo() {
        const firebaseUser = await this._waitForCurrentUser(1000)
        if (!firebaseUser) {
            console.warn(`Failed to refreshUserInfo`)
            return
        }

        try {
            await this._callFirebaseFunction('refreshUserClaims')
        } catch (e) {
            console.error('Failed to refresh user claims:', e)
        }
        await firebaseUser.reload()
        await firebaseUser.getIdToken(true)
        this.events.emit('changed', { user: await this.getCurrentUser() })
    }

    async generateLoginToken() {
        const response = await this._callFirebaseFunction<string>(
            'getLoginToken',
        )
        return { token: response.data }
    }

    async getJWTTokenForFeatureBase() {
        const response = await this._callFirebaseFunction<{
            encodedTokenForFeatureBase: string
        }>('getJWTTokenForFeatureBase')

        const data = response.data
        const encodedTokenForFeatureBase = data.encodedTokenForFeatureBase

        return { token: encodedTokenForFeatureBase }
    }

    private async handlePostLogin(user: User): Promise<void> {
        const authedUser = reshapeFBUser(user)
        this.events.emit('loginSuccess', { user: authedUser })
        await this.deps.onPostLogin?.(reshapeFBUser(user))
    }

    async registerWithEmailAndPassword(
        email: string,
        password: string,
    ): Promise<{ result: RegistrationResult }> {
        try {
            const {
                user,
            } = await this.deps.firebase.createUserWithEmailAndPassword(
                this.deps.firebase.getAuth(),
                email,
                password,
            )
            await this.handlePostLogin(user)
            return { result: { status: 'registered-and-authenticated' } }
        } catch (e) {
            const firebaseError: FirebaseError = e
            if (firebaseError.code === 'auth/invalid-email') {
                return { result: { status: 'error', reason: 'invalid-email' } }
            }
            if (firebaseError.code === 'auth/email-already-in-use') {
                return { result: { status: 'error', reason: 'email-exists' } }
            }
            if (firebaseError.code === 'auth/weak-password') {
                return { result: { status: 'error', reason: 'weak-password' } }
            }
            console.error(e)
            return { result: { status: 'error', reason: 'unknown' } }
        }
    }

    async loginWithToken(token: string) {
        const { user } = await this.deps.firebase.signInWithCustomToken(
            this.deps.firebase.getAuth(),
            token,
        )
        await this.handlePostLogin(user)
    }

    async loginWithEmailAndPassword(email: string, password: string) {
        const { user } = await this.deps.firebase.signInWithEmailAndPassword(
            this.deps.firebase.getAuth(),
            email,
            password,
        )
        await this.handlePostLogin(user)
    }

    async loginWithProvider(providerType: AuthProviderType): Promise<void> {
        const { user } = await this.deps.firebase.signInViaProvider(
            providerType,
        )
        await this.handlePostLogin(user)
    }

    async resetPassword(email: string) {
        await this.deps.firebase.sendPasswordResetEmail(
            this.deps.firebase.getAuth(),
            email,
        )
    }

    async signupWithEmailAndPassword(email: string, password: string) {
        const {
            user,
        } = await this.deps.firebase.createUserWithEmailAndPassword(
            this.deps.firebase.getAuth(),
            email,
            password,
        )
        await this.handlePostLogin(user)
    }

    async signOut() {
        await this.deps.firebase.getAuth().signOut()
        await this.deps.onPostLogout?.()
    }

    _getUserFromFirebaseUser(
        user?: User,
        // user?: FirebaseAuthTypes.User | null,
    ): AuthenticatedUser | null {
        if (!user) {
            return null
        }
        return {
            id: user.uid,
            displayName: user.displayName,
            email: user.email,
            emailVerified: user.emailVerified,
            provider: user.providerData[0]?.providerId,
            creationTime: user.metadata.creationTime,
        }
    }

    _callFirebaseFunction<ResponseData = any>(name: string, ...args: any[]) {
        return this.deps.firebase.httpsCallable<any, ResponseData>(
            this.deps.firebase.getFunctions(),
            name,
        )(...args)
    }
}
