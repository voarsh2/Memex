import { rawNormalizeUrl } from './utils'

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
    let parsedUrl: URL
    try {
        parsedUrl = new URL(url)
    } catch {
        // Not a web address, as a local file's ID with its protocol gone
        return url
    }
    const rulesObj = queryParamRules.get(parsedUrl.hostname)

    // Base case; domain doesn't have any special normalization rules
    if (!rulesObj) {
        return url
    }

    // Remove all query params that don't appear in special rules
    const rulesSet = new Set(rulesObj.rules)
    const rulesType = rulesObj.type

    const params = [...parsedUrl.searchParams.keys()]
    const paramsToDelete = params.filter((param) =>
        rulesType === 'keep' ? !rulesSet.has(param) : rulesSet.has(param),
    )

    // Don't reserialize an untouched URL, as that would change existing IDs
    if (!paramsToDelete.length) {
        return url
    }

    for (const param of paramsToDelete) {
        parsedUrl.searchParams.delete(param)
    }

    const result = parsedUrl.toString()
    return parsedUrl.pathname === '/' && !parsedUrl.search && !parsedUrl.hash
        ? result.replace(/\/$/, '')
        : result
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
