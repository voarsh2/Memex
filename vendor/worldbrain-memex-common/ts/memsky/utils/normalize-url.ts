import { normalizeUrl as _normalizeUrl } from '../../url-utils/normalize'

/**
 * NOTE: Only use this in the context of the memsky projects. NOT Memex
 */
export function normalizeUrl(url: string) {
    let firstStage = _normalizeUrl(url)
    let secondStage = encodeURIComponent(firstStage)
    return secondStage
}
