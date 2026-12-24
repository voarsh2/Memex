import type TypedEventEmitter from 'typed-emitter'
import type { PersonalCloudDeviceId } from '../personal-cloud/backend/types'

export interface AuthenticatedUser {
    id: string
    displayName: string | null
    email: string | null
    emailVerified: boolean
    provider?: string
    creationTime?: string
}

export interface AuthService {
    events: TypedEventEmitter<AuthServiceEvents>

    registerWithEmailAndPassword(
        email: string,
        password: string,
    ): Promise<{ result: RegistrationResult }>
    loginWithEmailAndPassword(email: string, password: string): Promise<void>
    loginWithToken(token: string): Promise<void>
    loginWithProvider(provider: AuthProviderType): Promise<void>
    refreshUserInfo(): Promise<void>
    getCurrentUser(): Promise<AuthenticatedUser | null>
    getCurrentToken(): Promise<{ token: string | null }>
    signOut(): void
    resetPassword(email: string): Promise<void>
    waitForAuthReady(): Promise<void>
    generateLoginToken(): Promise<{ token: string }>
    getJWTTokenForFeatureBase(): Promise<{ token: string }>
}

export interface AuthServiceEvents {
    changed: (event: { user: AuthenticatedUser | null }) => void
    loginSuccess: (event: { user: AuthenticatedUser }) => void
}

export type AuthResult = LoginResult | RegistrationResult
export type AuthError = LoginError | RegistrationError
export type LoginResult =
    | {
          status: 'authenticated' | 'cancelled'
      }
    | LoginError
export interface LoginError {
    status: 'error'
    reason:
        | 'popup-blocked'
        | 'invalid-email'
        | 'user-not-found'
        | 'wrong-password'
        | 'unknown'
    internalReason?: string
}

export type AuthProviderType = 'facebook' | 'google' | 'github' | 'twitter'

export type RegistrationResult =
    | {
          status: 'registered-and-authenticated' | 'cancelled'
      }
    | RegistrationError
export interface RegistrationError {
    status: 'error'
    reason: 'invalid-email' | 'email-exists' | 'weak-password' | 'unknown'
    internalReason?: string
}

export interface LoginHooks {
    onPostLogin?: (user: AuthenticatedUser) => Promise<void>
    onPostLogout?: () => Promise<void>
}

export type AuthChange =
    | {
          nextUser: AuthenticatedUser
          deviceId: PersonalCloudDeviceId
      }
    | {
          nextUser: null
          deviceId: null
      }
