import type { AuthService } from '@worldbrain/memex-common/ts/authentication/types'
import type { AuthServices } from './types'
import { MemoryAuthService } from '@worldbrain/memex-common/ts/authentication/memory'
import { MemorySubscriptionsService } from '@worldbrain/memex-common/ts/subscriptions/memory'

export function createAuthServices(options: {
    backend?: 'memory'
    /** Used instead of the in-memory stand-in */
    auth?: AuthService
}): AuthServices {
    return {
        auth: options.auth ?? new MemoryAuthService(),
        subscriptions: new MemorySubscriptionsService(),
    }
}
