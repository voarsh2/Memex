import type nodeFetch from 'node-fetch'
import type { Response as NodeFetchResponse } from 'node-fetch'

/**
 * Throws an Error with `name === 'AbortError'` if timeout exceeded.
 */
export async function fetchWithTimeout<
    Return extends NodeFetchResponse | Response
>(
    url: string,
    timeoutMs: number,
    opts: {
        fetch: typeof fetch | typeof nodeFetch
        signal?: AbortSignal
    },
): Promise<Return> {
    const controller = new AbortController()
    if (opts.signal) {
        opts.signal.addEventListener('abort', () => controller.abort())
    }
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs)
    const response = await opts.fetch(url, { signal: opts.signal })
    clearTimeout(timeoutId)
    return response as Return
}
