import fetchMock from 'fetch-mock'

/**
 * fetch-mock 12 dropped `sandbox()`. This gives each test setup its own
 * mocked fetch, with the small API surface our tests rely on.
 */
export function createFetchSandbox() {
    const instance = fetchMock.createInstance()
    const route = (method?: string, repeat?: number) =>
        function (matcher: any, response: any, options: any = {}) {
            // fetch-mock 12 ignores this option, leaving the first route to
            // answer. Our tests only use it to replace their single route.
            if (options.overwriteRoutes) {
                instance.removeRoutes()
            }
            instance.route(matcher, response, {
                ...(method ? { method } : {}),
                ...(repeat ? { repeat } : {}),
                ...options,
            })
            return sandbox
        }

    // Kept as passed: fetch-mock's own history lowercases header names
    const calls: Array<[string, any]> = []

    const sandbox = Object.assign(
        (url: any, options?: any) => {
            calls.push([url, options])
            return instance.fetchHandler(url, options)
        },
        {
            mock: route(),
            getOnce: route('get', 1),
            post: route('post'),
            calls: () => [...calls],
            lastCall: () => calls[calls.length - 1],
        },
    )
    return sandbox
}

export type FetchSandbox = ReturnType<typeof createFetchSandbox>
