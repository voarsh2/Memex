import { useEffect, useState } from 'react'
import type { PageVersionSummary, PageVersionsRemoteInterface } from './types'

export type PageVersionAvailability =
    | 'loading'
    | 'available'
    | 'none'
    | 'unavailable'

/**
 * Shares short-lived and in-flight lookups between the result list and other
 * page-copy controls. A failed or empty lookup is never presented as an
 * available copy.
 */
const inFlight = new WeakMap<
    PageVersionsRemoteInterface,
    Map<string, { request: Promise<PageVersionSummary[]>; generation: number }>
>()
const cached = new WeakMap<
    PageVersionsRemoteInterface,
    Map<
        string,
        { copies: PageVersionSummary[]; expiresAt: number; generation: number }
    >
>()
const CACHE_MS = 30_000
let cacheGeneration = 0
const invalidationListeners = new Set<() => void>()

export function invalidatePageVersionAvailability(
    remote?: PageVersionsRemoteInterface,
    url?: string,
) {
    if (!remote) {
        cacheGeneration++
    } else if (url == null) {
        cached.delete(remote)
        inFlight.delete(remote)
        cacheGeneration++
    } else {
        cached.get(remote)?.delete(url)
        inFlight.get(remote)?.delete(url)
        cacheGeneration++
    }
    invalidationListeners.forEach((listener) => listener())
}

function listPageVersions(
    remote: PageVersionsRemoteInterface,
    url: string,
): Promise<PageVersionSummary[]> {
    const now = Date.now()
    const generation = cacheGeneration
    let cachedByUrl = cached.get(remote)
    if (!cachedByUrl) {
        cachedByUrl = new Map()
        cached.set(remote, cachedByUrl)
    }
    const found = cachedByUrl.get(url)
    if (found && found.expiresAt > now && found.generation === generation) {
        return Promise.resolve(found.copies)
    }
    cachedByUrl.delete(url)

    let inFlightByUrl = inFlight.get(remote)
    if (!inFlightByUrl) {
        inFlightByUrl = new Map()
        inFlight.set(remote, inFlightByUrl)
    }

    const existing = inFlightByUrl.get(url)
    if (existing && existing.generation === generation) {
        return existing.request
    }

    const request = Promise.resolve().then(() => remote.listPageVersions(url))
    inFlightByUrl.set(url, { request, generation })
    request.then(
        (copies) => {
            if (
                generation === cacheGeneration &&
                inFlightByUrl?.get(url)?.request === request
            ) {
                cached.get(remote)?.set(url, {
                    copies,
                    expiresAt: Date.now() + CACHE_MS,
                    generation,
                })
            }
            if (inFlightByUrl?.get(url)?.request === request) {
                inFlightByUrl.delete(url)
            }
        },
        () => {
            if (inFlightByUrl?.get(url)?.request === request) {
                inFlightByUrl.delete(url)
            }
        },
    )
    return request
}

export function usePageVersionAvailability(
    remote: PageVersionsRemoteInterface | undefined,
    url: string,
    enabled = true,
): PageVersionAvailability {
    const [availability, setAvailability] =
        useState<PageVersionAvailability>('loading')
    const [generation, setGeneration] = useState(cacheGeneration)

    useEffect(() => {
        const listener = () => setGeneration(cacheGeneration)
        invalidationListeners.add(listener)
        return () => invalidationListeners.delete(listener)
    }, [])

    useEffect(() => {
        let isGone = false
        if (!enabled || !remote) {
            setAvailability('unavailable')
            return () => {
                isGone = true
            }
        }

        setAvailability('loading')
        listPageVersions(remote, url).then(
            (copies) => {
                if (!isGone && generation === cacheGeneration) {
                    setAvailability(copies.length ? 'available' : 'none')
                }
            },
            () => {
                if (!isGone && generation === cacheGeneration) {
                    setAvailability('unavailable')
                }
            },
        )
        return () => {
            isGone = true
        }
    }, [enabled, generation, remote, url])

    return availability
}
