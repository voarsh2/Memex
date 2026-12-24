import type firebaseModule from 'firebase-admin'
import type { CallableRequest, HttpsOptions } from 'firebase-functions/v2/https'
import type {
    FunctionsBackendServices,
    FunctionsConfigGetter,
    RequiredFunctionV2Modules,
} from '../types'
import { createStorage, createFunctionsServices } from '../setup'
import { createFirebaseCallable } from '../utils'

export function serviceMethodsAsFunctions<
    ServiceName extends keyof FunctionsBackendServices
>(options: {
    serviceName: ServiceName
    firebase: typeof firebaseModule
    methodNames: Array<
        [keyof FunctionsBackendServices[ServiceName], HttpsOptions?]
    >
    getConfig: FunctionsConfigGetter
    functions: RequiredFunctionV2Modules
}) {
    const asFunctions: { [key: string]: any } = {}
    for (const [methodName, opts] of options.methodNames) {
        asFunctions[methodName as string] = createFirebaseCallable(
            async (req: CallableRequest) => {
                const storage = await createStorage(options)
                const services = createFunctionsServices({
                    ...options,
                    storage,
                    getCurrentUserId: async () => req.auth?.uid,
                })

                return services[options.serviceName][methodName as string](
                    req.data,
                )
            },
            { opts, functions: options.functions },
        )
    }
    return asFunctions
}
