import { randomUUID } from 'crypto'
import type {
    BlueskyServiceInterface,
    CreateNewLinkFromMentionParams,
} from './types'
import {
    AUTH_VERIFY_EXPIRY_TIME,
    BSKY_AUTH_URL,
    FRONTEND_URL_DEV,
    FRONTEND_URL_PROD,
    FRONTEND_URL_STAGING,
    METADATA_PATH_DEV,
    METADATA_PATH_PROD,
    METADATA_PATH_STAGING,
    REDIRECT_URL_DEV,
    REDIRECT_URL_PROD,
    REDIRECT_URL_STAGING,
} from '../constants'
import { generatePKCE } from '../oauth/pkce'
import type {
    FunctionsBackendStorageModules,
    FunctionsConfig,
} from '../../firebase-backend/types'

export interface Dependencies {
    storageModules: Pick<FunctionsBackendStorageModules, 'bluesky'>
    getConfig: () => Pick<FunctionsConfig, 'deployment'>
}

export class BlueskyService implements BlueskyServiceInterface {
    constructor(private deps: Dependencies) {}

    initiateOAuthFlow: BlueskyServiceInterface['initiateOAuthFlow'] = async () => {
        let isProd =
            this.deps.getConfig().deployment.environment === 'production'
        let isStaging =
            this.deps.getConfig().deployment.environment === 'staging'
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

        let state = randomUUID()
        let pkce = generatePKCE()
        let now = Date.now()

        await this.deps.storageModules.bluesky.createOAuthState({
            state,
            codeVerifier: pkce.verifier,
            createdWhen: now,
            expiresWhen: now + AUTH_VERIFY_EXPIRY_TIME,
        })

        let url = new URL(BSKY_AUTH_URL)
        let queryParams = new URLSearchParams({
            client_id: frontendUrl + clientMetadataPath,
            redirect_uri: redirectUrl,
            response_type: 'code',
            scope: 'atproto',
            state,
            code_challenge: pkce.challenge,
            code_challenge_method: 'S256',
        })
        url.search = queryParams.toString()

        return {
            authUrl: url.href,
            error: null,
        }
    }
}
