import type * as adminModule from 'firebase-admin'
import { refreshUserSubscriptionStatus } from './subscriptions'
import {
    notAuthenticatedResponse,
    getUser,
    resultFormatter,
    createFirebaseCallable,
} from '../utils'
import type { FunctionsConfigGetter, RequiredFunctionV2Modules } from '../types'

export function subscriptionFunctions(
    admin: typeof adminModule,
    functions: RequiredFunctionV2Modules,
    getConfig: FunctionsConfigGetter,
) {
    return null
    /**
     * Helper function to extract Chargebee config from firebase function config, requires config to be set from cli.
     */
}
