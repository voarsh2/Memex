/** Reports each page load which the server redirected, with where it began */
export function listenForRedirects(
    webNavigation: any,
    onRedirect: (fromUrl: string, toUrl: string) => Promise<unknown>,
) {
    const navigatingTo = new Map<number, string>()
    webNavigation.onBeforeNavigate.addListener(({ tabId, frameId, url }) => {
        if (frameId === 0) {
            navigatingTo.set(tabId, url)
        }
    })
    webNavigation.onCommitted.addListener(
        ({ tabId, frameId, url, transitionQualifiers }) => {
            const from = navigatingTo.get(tabId)
            if (
                frameId !== 0 ||
                !from ||
                !transitionQualifiers.includes('server_redirect') ||
                !/^https?:/.test(url)
            ) {
                return
            }
            onRedirect(from, url).catch((err) =>
                console.error('Could not note a redirect', err),
            )
        },
    )
}
