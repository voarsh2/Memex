import type firebaseModule from 'firebase-admin'
import type {
    FunctionsConfigGetter,
    RequiredFunctionV2Modules,
} from '../../firebase-backend/types'
import { serviceMethodsAsFunctions } from '../../firebase-backend/services/server'

export function personalCloudFunctions(options: {
    firebase: typeof firebaseModule
    getConfig: FunctionsConfigGetter
    functions: RequiredFunctionV2Modules
}) {
    return serviceMethodsAsFunctions({
        ...options,
        serviceName: 'personalCloud',
        methodNames: [
            ['downloadClientUpdates'],
            ['uploadClientUpdates'],
            ['countPendingClientUpdates'],
        ],
    })
}
