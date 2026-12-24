import type * as adminModule from 'firebase-admin'
import type { FunctionsConfigGetter, RequiredFunctionV2Modules } from '../types'
import { createStorage } from '../setup'
import { captureException } from '../sentry'
import {
    BSKY_TOKEN_URL,
    FRONTEND_URL_DEV,
    FRONTEND_URL_PROD,
    METADATA_PATH_DEV,
    METADATA_PATH_PROD,
    REDIRECT_URL_DEV,
    REDIRECT_URL_PROD,
    FIREBASE_BSKY_PROVIDER_ID,
    FRONTEND_URL_STAGING,
    REDIRECT_URL_STAGING,
    METADATA_PATH_STAGING,
} from '../../bsky/constants'
import { generateDPoPProof } from '../../bsky/oauth/dpop'
import { getProfileData } from '../../bsky/api-interactions/get-profile'
import type { UserReference } from '../../web-interface/types/users'

interface BlueskyTokenResponse {
    access_token: string
    refresh_token: string
    scope: string
    expires_in: number
    /** atproto account DID (like the ID) */
    sub: string
}

async function exchangeCodeForToken(params: {
    code: string
    redirectUrl: string
    pkceCodeVerifier: string
    clientMetadataUrl: string
}): Promise<BlueskyTokenResponse> {
    const fetchToken = (proof: string) =>
        fetch(BSKY_TOKEN_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
                DPoP: proof,
            },
            body: new URLSearchParams({
                code: params.code,
                client_id: params.clientMetadataUrl,
                grant_type: 'authorization_code',
                redirect_uri: params.redirectUrl,
                code_verifier: params.pkceCodeVerifier,
            }),
        })

    // First do a request without the nonce to get the nonce in the failed response
    let { proof: missingNonceProof } = generateDPoPProof()
    let firstTokenResponse = await fetchToken(missingNonceProof)
    // TODO: Check if the response is 401 and error set to `use_dpop_nonce`

    let nonce = firstTokenResponse.headers.get('DPoP-Nonce')

    // NOTE: For now we're just throwing the private key away. BUT if we want to implement further bsky API calls,
    //  we'll need to store it so we can re-use it in those later calls. For now, we only need to do a single API call here.
    const { proof, privateKey } = generateDPoPProof(nonce)

    // Now do a request with the nonce, which should get us our token
    let secondTokenResponse = await fetchToken(proof)

    if (!secondTokenResponse.ok) {
        let errorBody = await secondTokenResponse.text()
        throw new Error(
            `Failed to exchange code for tokens: ${secondTokenResponse.status} ${errorBody}`,
        )
    }

    let token = (await secondTokenResponse.json()) as BlueskyTokenResponse
    if (!token.scope.includes('atproto')) {
        throw new Error('Missing atproto scope')
    }

    return token
}

export function initBlueskyOAuthRedirectHandlerFunction(options: {
    firebase: typeof adminModule
    functions: RequiredFunctionV2Modules
    getConfig: FunctionsConfigGetter
}) {
    return options.functions.https.onRequest(
        { cors: true },
        async (request, response) => {
            try {
                let storage = await createStorage(options)
                let {
                    code,
                    state,
                    iss,
                    error,
                    error_description,
                } = request.query

                if (error != null) {
                    response
                        .status(400)
                        .send(
                            `Encountered error with bsky auth server: ${error_description}`,
                        )
                    return
                }

                let isProd =
                    options.getConfig().deployment.environment === 'production'

                let isStaging =
                    options.getConfig().deployment.environment === 'staging'

                let frontendUrl = isProd
                    ? FRONTEND_URL_PROD
                    : isStaging
                    ? FRONTEND_URL_STAGING
                    : FRONTEND_URL_DEV
                let redirectUrl = isProd
                    ? REDIRECT_URL_PROD
                    : isStaging
                    ? REDIRECT_URL_STAGING
                    : REDIRECT_URL_DEV
                let clientMetadataPath = isProd
                    ? METADATA_PATH_PROD
                    : isStaging
                    ? METADATA_PATH_STAGING
                    : METADATA_PATH_DEV

                if (
                    !code ||
                    !state ||
                    !iss ||
                    typeof code !== 'string' ||
                    typeof state !== 'string' ||
                    typeof iss !== 'string'
                ) {
                    response.status(400).send('Missing required parameters')
                    return
                }

                // Validate state parameter is in the DB + not yet expired
                let stateData = await storage.modules.bluesky.findOAuthState({
                    state,
                })
                if (!stateData || stateData.expiresWhen < Date.now()) {
                    response.status(400).send('Invalid state')
                    return
                }

                await storage.modules.bluesky.deleteOAuthState({
                    state,
                })

                let bskyToken: BlueskyTokenResponse
                try {
                    bskyToken = await exchangeCodeForToken({
                        code,
                        redirectUrl,
                        pkceCodeVerifier: stateData.codeVerifier,
                        clientMetadataUrl: frontendUrl + clientMetadataPath,
                    })
                } catch (error) {
                    await captureException(error)
                    response
                        .status(400)
                        .send(
                            `Failed to exchange code for tokens: ${error.message}`,
                        )
                    return
                }
                // NOTE: We're not doing anything with the token here, as we're only verifying their identity. But
                //  if we wanna do more stuff later, like perform ops on the user's behalf, we need to manage this.
                let bskyUserDID = bskyToken.sub

                // TODO: Update to verify the original handle matches the profile data (couldn't get it to work, and everything seems fine without this, so leaving it for now)
                // await verifyDIDConsistentWithAuthIssuer(bskyToken.sub, iss)

                let fbAuth = options.firebase.auth()
                let profileData = await getProfileData(bskyUserDID)

                let existingStoredUser = await storage.modules.users.findUserByPlatformId(
                    FIREBASE_BSKY_PROVIDER_ID,
                    bskyUserDID,
                )

                let userReference: UserReference
                if (existingStoredUser) {
                    userReference = {
                        id: existingStoredUser.id,
                        type: 'user-reference',
                    }
                } else {
                    // Create a new user in Firebase Auth if no user stored in DB for bsky DID
                    let fbUser = await fbAuth.createUser({
                        displayName: profileData.displayName,
                    })
                    userReference = {
                        id: fbUser.uid,
                        type: 'user-reference',
                    }
                }

                // Ensure a user now exists in the DB for deduping the next time this bsky user signs in
                await storage.modules.users.ensureUser(
                    {
                        displayName: profileData.displayName,
                        platform: FIREBASE_BSKY_PROVIDER_ID,
                        platformId: bskyUserDID,
                    },
                    userReference,
                )

                await storage.modules.bluesky.createBlueskyUserIfNeeded({
                    ...profileData,
                    user: userReference,
                    createdWhen: Date.now(),
                    updatedWhen: Date.now(),
                })

                let customToken = await fbAuth.createCustomToken(
                    userReference.id.toString(),
                )

                response.redirect(
                    `${frontendUrl}/oauth/callback#${customToken}`,
                )
            } catch (error) {
                await captureException(error)
                response
                    .status(400)
                    .send(`Authentication validation failed: ${error.message}`)
            }
        },
    )
}
