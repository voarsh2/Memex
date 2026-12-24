import type * as adminModule from 'firebase-admin'
import type { RequiredFunctionV2Modules } from '../types'
import { createFirebaseCallable } from '../utils'
import jsonwebtoken from 'jsonwebtoken'
import { randomUUID } from 'crypto'

export function authFunctions(options: {
    firebase: typeof adminModule
    functions: RequiredFunctionV2Modules
}) {
    const isProd = process.env.GCLOUD_PROJECT === 'worldbrain-1057'

    const getLoginToken = createFirebaseCallable(
        async (request) => {
            const uid = request.auth && request.auth.uid
            if (uid) {
                return options.firebase.auth().createCustomToken(uid)
            } else {
                return null
            }
        },
        {
            functions: options.functions,
            opts: { concurrency: 60, minInstances: isProd ? 1 : 0 },
        },
    )

    const getJWTTokenForFeatureBase = createFirebaseCallable(
        async (request) => {
            const uid = request.auth && request.auth.uid

            if (!uid) {
                return null
            }

            let user = await options.firebase.auth().getUser(request.auth.uid)

            const token = options.firebase.auth().createCustomToken(uid)

            if (token && user.email != null) {
                const featurebaseAPIKey = process.env.FEATUREBASE_SSO_KEY
                let userData = {
                    email: user.email,
                    name: user.displayName ?? 'Anonymous User',
                    jti: randomUUID(),
                }

                const encodedTokenForFeatureBase = jsonwebtoken.sign(
                    userData,
                    featurebaseAPIKey,
                    {
                        algorithm: 'HS256',
                    },
                )

                return { encodedTokenForFeatureBase }
            }
            return null
        },
        {
            functions: options.functions,
            opts: { concurrency: 60, minInstances: isProd ? 1 : 0 },
        },
    )

    return { getLoginToken, getJWTTokenForFeatureBase }
}
