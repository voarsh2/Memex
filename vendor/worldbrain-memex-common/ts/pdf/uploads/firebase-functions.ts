import type firebaseModule from 'firebase-admin'
import type {
    FunctionsConfigGetter,
    RequiredFunctionV2Modules,
} from '../../firebase-backend/types'
import { serviceMethodsAsFunctions } from '../../firebase-backend/services/server'
import { createStorage } from '../../firebase-backend/setup'
import { GET_PDF_STATUS_ROUTE, UPDATE_PDF_STATUS_ROUTE } from './constants'
import {
    getPdfUploadStatus,
    GetPdfUploadStatusTokenError,
    updatePdfUploadStatus,
    UpdatePdfUploadStatusTokenError,
} from './utils'

export function pdfUploadsHttpFunction(options: {
    firebase: typeof firebaseModule
    functions: RequiredFunctionV2Modules
    getConfig: FunctionsConfigGetter
}) {
    return options.functions.https.onRequest(
        { cors: true },
        async (req, resp) => {
            const config = options.getConfig()
            const secretPlain =
                config?.content_sharing?.cloudflare_worker_credentials
            if (!secretPlain) {
                throw new Error(
                    'Cloudflare credentials were not supplied to Cloud Function - Please set via FB CLI "functions:config:set content_sharing.cloudflare_worker_credentials="XXX""',
                )
            }
            const storage = await createStorage(options)
            const tokenString = req.query.token as string | null
            if (req.path === UPDATE_PDF_STATUS_ROUTE) {
                const result = await updatePdfUploadStatus({
                    storageManager: storage.manager,
                    secretPlain,
                    tokenString,
                })
                if (result.error === 'token-error') {
                    const {
                        response,
                    } = result as UpdatePdfUploadStatusTokenError
                    resp.status(response.errorStatus)
                    resp.send({
                        error: response.error,
                        message: response.errorText,
                    })
                } else if ((result as any).error) {
                    resp.status(400)
                    resp.send({ error: (result as any).error })
                } else {
                    resp.send(result)
                }
            } else if (req.path === GET_PDF_STATUS_ROUTE) {
                const result = await getPdfUploadStatus({
                    storageManager: storage.manager,
                    secretPlain,
                    tokenString,
                })
                if (result.error === 'token-error') {
                    const { response } = result as GetPdfUploadStatusTokenError
                    resp.status(response.errorStatus)
                    resp.send({
                        error: response.error,
                        message: response.errorText,
                    })
                } else if ((result as any).error) {
                    resp.status(400)
                    resp.send({ error: (result as any).error })
                } else {
                    resp.send(result)
                }
            } else {
                resp.status(404)
                resp.send('Unknown path: ' + req.path)
            }
        },
    )
}

export function pdfUploadsServiceFunctions(options: {
    firebase: typeof firebaseModule
    getConfig: FunctionsConfigGetter
    functions: RequiredFunctionV2Modules
}) {
    return serviceMethodsAsFunctions({
        ...options,
        serviceName: 'pdfUploads',
        methodNames: [['requestUpload'], ['requestDownload']],
    })
}
