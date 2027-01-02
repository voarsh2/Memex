import type { AnyConsumptionProgress } from './types'
import { readingResourceKey, youtubeResourceKey } from './progress'
import { normalizeUrl } from '../url-utils/normalize'

/** Absence of a filter means all saved items, regardless of consumption. */
export type ConsumptionFilter = 'in-progress' | 'completed' | 'not-started'

export function parseConsumptionFilter(value: unknown): ConsumptionFilter | undefined {
    return value === 'in-progress' || value === 'completed' || value === 'not-started'
        ? value : undefined
}

/**
 * Saved-page URLs can be normalized (scheme-less), while player URLs are full.
 * Resolve both to the same personal-state identity. Only YouTube hosts count
 * as video identities; arbitrary URLs containing "youtube.com" do not.
 */
export function progressResourceKeyForUrl(value: string): string {
    try {
        const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(value) ? value : `https://${value}`)
        const host = url.hostname.toLowerCase()
        let id: string | null = null
        if (host === 'youtu.be' || host === 'www.youtu.be') {
            id = url.pathname.split('/')[1]
        } else if (host === 'youtube.com' || host.endsWith('.youtube.com')) {
            id = url.searchParams.get('v')
            if (!id && /^\/(embed|shorts|live)\//.test(url.pathname)) {
                id = url.pathname.split('/')[2]
            }
        }
        if (id) return youtubeResourceKey(id)
    } catch {
        // The shared normalizer also handles saved internal page identifiers.
    }
    return readingResourceKey(value)
}

export function consumptionState(progress?: AnyConsumptionProgress | null): ConsumptionFilter {
    if (progress?.completed) return 'completed'
    const started = progress && (progress.restarted || (progress.kind === 'reading'
        ? progress.positionRatio > 0 || progress.furthestRatio > 0
        : progress.positionSeconds > 0 || progress.furthestSeconds > 0))
    return started ? 'in-progress' : 'not-started'
}

/** By what the progress is kept under, else the address it was read from */
export function findConsumptionProgress(
    progress: readonly AnyConsumptionProgress[] | undefined,
    url: string,
): AnyConsumptionProgress | undefined {
    const key = progressResourceKeyForUrl(url)
    return (
        progress?.find((item) => item.resourceKey === key) ??
        progress?.find(
            (item) =>
                item.kind === 'reading' &&
                normalizeUrl(item.sourceUrl) === normalizeUrl(url),
        )
    )
}

export function createConsumptionFilter(
    filter: ConsumptionFilter,
    progress: AnyConsumptionProgress[],
): (url: string) => boolean {
    const byKey = new Map(progress.map(item => [item.resourceKey, item]))
    // Reading URLs use the same normalized keys as saved-page search.
    const byReadingUrl = new Map(progress.filter(
        (item): item is Extract<AnyConsumptionProgress, { kind: 'reading' }> =>
            item.kind === 'reading',
    ).map(item => [normalizeUrl(item.sourceUrl), item]))
    return url => {
        const key = progressResourceKeyForUrl(url)
        const item = byKey.get(key) ?? byReadingUrl.get(normalizeUrl(url))
        return consumptionState(item) === filter
    }
}

export function matchesConsumptionFilter(
    url: string,
    filter: ConsumptionFilter,
    progress: AnyConsumptionProgress[],
): boolean {
    return createConsumptionFilter(filter, progress)(url)
}
