import type firebaseModule from 'firebase-admin'
import { createStorage } from '../setup'
import type {
    FunctionsBackendStorage,
    FunctionsConfigGetter,
    RequiredFunctionV2Modules,
} from '../types'
import type { FirebaseApplicationLayer } from './types'
import { ALLOWED_STORAGE_MODULE_OPERATIONS } from './allowed-operations'
import { createFirebaseCallable } from '../utils'

function createServerApplicationLayer(options: {
    storage: FunctionsBackendStorage
}): FirebaseApplicationLayer {
    return {
        executeStorageModuleOperation: async (params) => {
            const allowedOperations =
                ALLOWED_STORAGE_MODULE_OPERATIONS[params.storageModule]
            if (
                !allowedOperations ||
                !(allowedOperations as any)[params.operationName]
            ) {
                return {
                    error: `Access to operation '${params.operationName}' of storage module ${params.storageModule} not allowed or doesn't exist`,
                }
            }
            const storageModule = options.storage.modules[params.storageModule]
            return (storageModule as any).operation(
                params.operationName,
                params.operationArgs,
            )
        },
    }
}

export function createServerApplicationLayerAsFunction(options: {
    firebase: typeof firebaseModule
    getConfig: FunctionsConfigGetter
    functions: RequiredFunctionV2Modules
}) {
    const isProd = process.env.GCLOUD_PROJECT === 'worldbrain-1057'
    return createFirebaseCallable<{ methodName: string; methodArgs: any }>(
        async (req) => {
            const storage = await createStorage(options)
            const applicationLayer = createServerApplicationLayer({ storage })
            return applicationLayer[req.data.methodName](req.data.methodArgs)
        },
        {
            functions: options.functions,
            opts: {
                concurrency: 60,
                minInstances: isProd ? 1 : 0,
            },
        },
    )
}
