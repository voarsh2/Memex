import type firebaseModule from 'firebase-admin'
import type {
    FunctionsConfigGetter,
    RequiredFunctionV2Modules,
} from '../firebase-backend/types'
import { serviceMethodsAsFunctions } from '../firebase-backend/services/server'
import { createStorage } from '../firebase-backend/setup'
import { handleApiRequest } from './api'
import { ApiRequest, ApiResponse } from './types'

export function publicApiHttpFunction(options: {
    firebase: typeof firebaseModule
    functions: RequiredFunctionV2Modules
    getConfig: FunctionsConfigGetter
}) {
    return options.functions.https.onRequest(
        { cors: true },
        async (req, resp) => {
            let apiResponse: ApiResponse = { error: 'internal-error' }
            try {
                const path = req.path.slice('/api'.length) as ApiRequest['path']
                const storage = await createStorage(options)
                apiResponse = await handleApiRequest({
                    storageManager: storage.manager,
                    apiStorage: storage.modules.publicApi,
                    providedKey: {
                        id: req.header('X-Memex-Personal-Key-ID'),
                        secretPlain: req.header('X-Memex-Personal-Key-Secret'),
                    },
                    request: {
                        method: req.method.toUpperCase() as ApiRequest['method'],
                        path,
                        params: req.method === 'GET' ? req.query : req.body,
                    },
                    autoPkType: 'string',
                })
            } catch (err) {
                console.error('Error while handling API request', err)
            }
            resp.header('Access-Control-Allow-Origin', '*')
            resp.header('Access-Control-Allow-Methods', '*')
            resp.header('Access-Control-Allow-Headers', '*')
            resp.send(apiResponse)
        },
    )
}

export function publicApiServiceFunctions(options: {
    firebase: typeof firebaseModule
    getConfig: FunctionsConfigGetter
    functions: RequiredFunctionV2Modules
}) {
    return serviceMethodsAsFunctions({
        ...options,
        serviceName: 'publicApi',
        methodNames: [
            ['createPersonalKey'],
            ['getPersonalKeys'],
            ['deletePersonalKey'],
        ],
    })
}
