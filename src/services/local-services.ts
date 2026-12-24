import type { AuthServices } from './types'
import { MemoryAuthService } from '@worldbrain/memex-common/ts/authentication/memory'
import { MemorySubscriptionsService } from '@worldbrain/memex-common/ts/subscriptions/memory'

export function createAuthServices(options: {
    backend?: 'memory'
}): AuthServices {
    return {
        auth: new MemoryAuthService(),
        subscriptions: new MemorySubscriptionsService(),
    }
}
