import { rawNormalizeUrl } from './utils'

interface UrlWithParsedQuery {
    protocol: string
    hostname: string
    pathname: string
    query: Record<string, string>
}

function parseUrl(url: string): UrlWithParsedQuery {
    const urlObj = new URL(url)
    return {
        protocol: urlObj.protocol,
        hostname: urlObj.hostname,
        pathname: urlObj.pathname,
        query: Object.fromEntries(urlObj.searchParams.entries()),
    }
}

import { defaultNormalizationOpts } from './defaults'
import { NormalizationOptions } from './types'
import queryParamRules from './query-string-normalization-rules'

export * from './utils'
export const PROTOCOL_PATTERN = /^\w+:\/\//

/**
 * Applies our custom query-param normalization rules for specific sites, removing all
 * but specific params from the query string.
 */
function applyQueryParamsRules(url: string): string {
    const parsedUrl = parseUrl(url)
    const rulesObj = queryParamRules.get(parsedUrl.hostname!)

    // Base case; domain doesn't have any special normalization rules
    if (!rulesObj) {
        return url
    }

    // Remove all query params that don't appear in special rules
    const rulesSet = new Set(rulesObj.rules)
    const rulesType = rulesObj.type

    const searchParams = parsedUrl.searchParams
    const paramsToProcess = [...searchParams.keys()]

    for (const param of paramsToProcess) {
        const shouldDelete =
            rulesType === 'keep' ? !rulesSet.has(param) : rulesSet.has(param)

        if (shouldDelete) {
            searchParams.delete(param)
        }
    }

    return parsedUrl.toString()
}

export function normalizeUrl(
    url: string,
    customOpts: NormalizationOptions = {},
): string {
    let normalized

    try {
        normalized = rawNormalizeUrl(url, {
            ...defaultNormalizationOpts,
            ...customOpts,
        } as any)
    } catch (err) {
        if (!(customOpts?.suppressParseError ?? true)) {
            throw err
        }
        normalized = url
    }

    if (!customOpts.skipQueryRules) {
        normalized = applyQueryParamsRules(normalized)
    }

    // Remove the protocol; we don't need/want it for IDs
    return !customOpts.skipProtocolTrim
        ? normalized.replace(PROTOCOL_PATTERN, '')
        : normalized
}
