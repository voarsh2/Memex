import type { AuthServices } from './types'
import {
    createAuthDependencies,
    DevAuthState,
} from 'src/authentication/background/setup'

/** Legacy-only Firebase authentication composition. */
export function createFirebaseAuthServices(): AuthServices {
    const authDeps = createAuthDependencies({
        redirectUrl: 'https://memex.cloud/auth/chargebee/callback',
        devAuthState: process.env.DEV_AUTH_STATE as DevAuthState,
    })

    return {
        auth: authDeps.authService,
        subscriptions: authDeps.subscriptionService,
    }
}
