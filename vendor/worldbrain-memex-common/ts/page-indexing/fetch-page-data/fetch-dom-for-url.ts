import type nodeFetch from 'node-fetch'
import { fetchWithTimeout } from '../../utils/fetch-timeout'
import { handleResponseErrorStatus, FetchPageDataError } from './errors'

export function fetchDOMForUrl(
    url: string,
    opts: {
        timeout: number
        fetch: typeof fetch | typeof nodeFetch
        domParser: (html: string) => Document
    },
): { run: () => Promise<Document>; cancel: () => void } {
    const controller = new AbortController()

    return {
        cancel: () => controller.abort(),
        run: async () => {
            try {
                const response = await fetchWithTimeout(url, opts.timeout, {
                    fetch: opts.fetch,
                    signal: controller.signal,
                })

                if (response.status !== 200) {
                    handleResponseErrorStatus(response.status)
                }
                const text = await response.text()
                return opts.domParser(text)
            } catch (error) {
                if (error.name === 'AbortError') {
                    throw new FetchPageDataError(
                        'Data fetch timeout',
                        'temporary',
                    )
                } else {
                    throw error
                }
            }
        },
    }
}
