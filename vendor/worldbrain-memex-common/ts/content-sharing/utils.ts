import type fetch from 'node-fetch'
import type { AutoPk } from '../storage/types'
import {
    AnnotationPrivacyLevels,
    AnnotationPrivacyState,
} from '../annotations/types'
import moment from 'moment'
import type {
    ExceptionCapturer,
    FunctionsConfig,
    FunctionsConfigGetter,
} from '../firebase-backend/types'
import type { SharedListTimestampSetRequest } from '../page-activity-indicator/backend/types'
import {
    CLOUDFLARE_WORKER_URLS,
    MEMEX_SERVERS_AVAILABLE,
} from './storage/constants'
import { SHARED_LIST_TIMESTAMP_SET_ROUTE } from '../page-activity-indicator/backend/constants'

export type EnvType = 'production' | 'staging' | 'local'

export function makeAnnotationPrivacyLevel(params: AnnotationPrivacyState) {
    if (params.public) {
        return params.protected
            ? AnnotationPrivacyLevels.SHARED_PROTECTED
            : AnnotationPrivacyLevels.SHARED
    } else {
        return params.protected
            ? AnnotationPrivacyLevels.PROTECTED
            : AnnotationPrivacyLevels.PRIVATE
    }
}

export function maybeGetAnnotationPrivacyState(
    level: AnnotationPrivacyLevels,
): AnnotationPrivacyState | null {
    if (level === null || typeof level === undefined) {
        return null
    }

    return getAnnotationPrivacyState(level)
}

export function getAnnotationPrivacyState(
    level: AnnotationPrivacyLevels,
): AnnotationPrivacyState {
    return {
        protected:
            level === AnnotationPrivacyLevels.PROTECTED ||
            level === AnnotationPrivacyLevels.SHARED_PROTECTED,
        public:
            level === AnnotationPrivacyLevels.SHARED ||
            level === AnnotationPrivacyLevels.SHARED_PROTECTED,
    }
}

// NOTE: Assumes env is on process.env.NODE_ENV
function getBaseUrl() {
    let environment: EnvType = 'staging'
    if (process.env.NODE_ENV === 'production') {
        environment = 'production'
    }
    if (process.env.USE_FIREBASE_EMULATOR === 'true') {
        environment = 'local'
    }
    return getWebUIBaseUrl(environment)
}

/**
 * A self-hosted server is neither production nor staging: its web app is
 * wherever whoever runs it put it, so is set while running. Kept on the global
 * object, as the extension's in-page scripts are each bundled with their own
 * copy of this module, and share only that
 */
const WEB_URL_KEY = Symbol.for('memex.selfHostedWebUrl')
const shared = globalThis as { [WEB_URL_KEY]?: string }

export function setSelfHostedWebUrl(url: string | undefined) {
    shared[WEB_URL_KEY] = url?.trim().replace(/\/+$/, '') || undefined
}

export const NO_WEB_APP_NOTE =
    'To share links, set your web app address in Settings.'

/** Whether there is anywhere for a feed or a shared link to open */
export const hasWebApp = () =>
    MEMEX_SERVERS_AVAILABLE || shared[WEB_URL_KEY] != null

export function getWebUIBaseUrl(environment: EnvType) {
    const selfHostedWebUrl = shared[WEB_URL_KEY]
    if (selfHostedWebUrl) {
        return selfHostedWebUrl
    }
    if (environment === 'production') {
        return `https://memex.social`
    }
    if (environment === 'staging') {
        return `https://staging.memex.social`
    }
    return `http://localhost:3000`
}

/** The web app: one's own when its address is set, else the hosted one */
export function getWebAppUrl() {
    return getWebUIBaseUrl(
        process.env.NODE_ENV === 'production' ? 'production' : 'staging',
    )
}

export function getListShareUrl(options: {
    remoteListId: string
    collaborationKey?: string
}) {
    const keyParam = options.collaborationKey
        ? `?key=${options.collaborationKey}`
        : ''
    return `${getBaseUrl()}/c/${options.remoteListId}${keyParam}`
}

export function extractListShareUrlParts(url: string): {
    remoteListId: string
    collaborationKey?: string
} {
    const [_, remoteListId, __, collaborationKey] =
        url.match(/^https?:\/\/.+\/c\/([\w-]+)(\?key=([\w-]+))?$/) ?? []
    if (!remoteListId) {
        throw new Error(
            `Could not extract parts from given list share URL: ${url}`,
        )
    }

    return { remoteListId, collaborationKey }
}

/**
 * @deprecated These type of page links are no longer supported. Use `getSinglePageShareUrl` instead.
 */
export function getPageShareUrl(options: { remotePageInfoId: string }) {
    return `${getBaseUrl()}/p/${options.remotePageInfoId}`
}

export function getPageLinkPath(options: {
    remoteListId: AutoPk
    remoteListEntryId: AutoPk
    collaborationKey?: string
}): string {
    const keyParam = options.collaborationKey
        ? `?key=${options.collaborationKey}`
        : ''
    return `/c/${options.remoteListId}/p/${options.remoteListEntryId}${keyParam}`
}

export function getNoteShareUrl(options: { remoteAnnotationId: string }) {
    return `${getBaseUrl()}/a/${options.remoteAnnotationId}`
}

export function getFeedUrl() {
    return `${getBaseUrl()}/feed`
}

export function isShareUrl(url: string) {
    return url.startsWith(getBaseUrl())
}

export const createPageLinkListTitle = (date = new Date()) =>
    moment(date).format('MMMM Do YYYY, h:mma')

export const extractIdsFromSinglePageShareUrl = (
    url: string,
): {
    remoteListId: AutoPk
    remoteListEntryId: AutoPk
} => {
    const match = url.match(/\/c\/(\w+)\/p\/(\w+)$/)
    if (!match) {
        throw new Error('Invalid URL')
    }
    return {
        remoteListId: match[1],
        remoteListEntryId: match[2],
    }
}

export const buildMaterializedPath = (...treeIds: AutoPk[]): string =>
    treeIds
        .filter((id) => id != null)
        .map((id) => id.toString())
        .reduce(
            (prevId, nextId) => `${prevId}${prevId.length ? ',' : ''}${nextId}`,
            '',
        )

export const extractMaterializedPathIds = (
    path: string | null,
    expectedIdType: 'string' | 'number',
): AutoPk[] => {
    if (!path?.length) {
        return []
    }
    const stringIds = path.split(',')
    if (expectedIdType === 'string') {
        return stringIds
    }
    return stringIds.map((id) => Number(id))
}

export async function setCloudflareListTimestamp(
    data: { sharedList: AutoPk; timestamp: number },
    deps: {
        fetch: typeof fetch
        captureException: ExceptionCapturer
        getConfig: FunctionsConfigGetter
    },
): Promise<void> {
    const requestBody: SharedListTimestampSetRequest = {
        sharedListTimestamps: [[data.sharedList.toString(), data.timestamp]],
    }
    try {
        const config = deps.getConfig()
        const credentials =
            config?.content_sharing?.cloudflare_worker_credentials
        if (!credentials) {
            throw new Error(
                'Cloudflare credentials were not supplied to Cloud Function - Please set via FB CLI "functions:config:set content_sharing.cloudflare_worker_credentials="XXX""',
            )
        }

        const workerUrl =
            config.deployment?.environment === 'production'
                ? CLOUDFLARE_WORKER_URLS.production
                : CLOUDFLARE_WORKER_URLS.staging

        const response = await deps.fetch(
            workerUrl + SHARED_LIST_TIMESTAMP_SET_ROUTE,
            {
                method: 'POST',
                headers: { Authorization: `Basic ${credentials}` },
                body: JSON.stringify(requestBody),
            },
        )

        if (!response.ok) {
            throw new Error(
                `Could not reach Cloudflare worker to update sharedLists' timestamp - response text: ${await response.text()}`,
            )
        }
    } catch (err) {
        await deps.captureException(err)
        throw err // Still throw error to make sure it shows up in GCloud logs
    }
}
