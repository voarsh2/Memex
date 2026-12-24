import type * as adminModule from 'firebase-admin'
import type { FunctionsConfigGetter, RequiredFunctionV2Modules } from '../types'
import { serviceMethodsAsFunctions } from '../services/server'
import { initBlueskyOAuthRedirectHandlerFunction } from './redirect-handler'
import { initBlueskyBotMentionHandlerFunction } from './bot-mention-handler'

export function bskyFunctions(options: {
    firebase: typeof adminModule
    functions: RequiredFunctionV2Modules
    getConfig: FunctionsConfigGetter
}) {
    let serviceMethodFunctions = serviceMethodsAsFunctions({
        firebase: options.firebase,
        getConfig: options.getConfig,
        functions: options.functions,
        serviceName: 'bluesky',
        methodNames: [['initiateOAuthFlow']],
    })

    return {
        ...serviceMethodFunctions,
        handleBotMention: initBlueskyBotMentionHandlerFunction(options),
        handleOAuthRedirect: initBlueskyOAuthRedirectHandlerFunction(options),
    }
}
