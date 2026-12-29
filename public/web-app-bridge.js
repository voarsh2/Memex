// Runs only on the address of one's own web app, in its tabs and in frames of
// it, and passes its sign-in messages to the extension. The hosted web app
// messages the extension directly, but Chrome only lets the sites named in the
// manifest do that
;(() => {
    // Once in a page. One left by a reloaded extension no longer counts
    if (window.memexWebAppBridge?.()) {
        return
    }
    const extension = chrome.runtime
    window.memexWebAppBridge = () => Boolean(extension?.id)

    const SERVER_KEY = '@Sync-server'
    const toPage = (message) =>
        window.postMessage(
            { from: 'memex-extension', ...message },
            location.origin,
        )

    // With when the extension was signed out, as a tab may open long after
    const ready = async () => {
        const stored = await chrome.storage.local.get(SERVER_KEY)
        toPage({
            type: 'ready',
            signedOutAt: stored[SERVER_KEY]?.signedOutAt,
        })
    }

    const onMessage = async (event) => {
        const { data } = event
        // Reloading the extension adds another of these scripts. Once that one
        // speaks, leave the page to it, or this one would answer first
        if (data?.from === 'memex-extension' && data.type === 'ready') {
            if (!extension?.id) {
                window.removeEventListener('message', onMessage)
            }
            return
        }
        if (event.source !== window || data?.to !== 'memex-extension') {
            return
        }
        if (data.type === 'hello') {
            await ready()
            return
        }
        let response = null
        try {
            response = await chrome.runtime.sendMessage({
                memexWebApp: data.body,
            })
        } finally {
            // The page waits for an answer, even from a reloaded extension
            toPage({ type: 'response', id: data.id, response })
        }
    }
    window.addEventListener('message', onMessage)

    // Says when someone else is signed in, and not when a session is renewed
    chrome.storage.onChanged.addListener((changes, area) => {
        const change = area === 'local' && changes[SERVER_KEY]
        if (
            change &&
            change.oldValue?.session?.userId !==
                change.newValue?.session?.userId
        ) {
            // The web app must not answer a sign-out by signing back in
            toPage({
                type: 'changed',
                signedOut: !change.newValue?.session,
                signedOutAt: change.newValue?.signedOutAt,
            })
        }
    })

    ready()
})()
