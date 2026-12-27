// Runs only on the address of one's own web app, in its tabs and in frames of
// it, and passes its sign-in messages to the extension. The hosted web app
// messages the extension directly, but Chrome only lets the sites named in the
// manifest do that
;(() => {
    const SERVER_KEY = '@Sync-server'
    const toPage = (message) =>
        window.postMessage(
            { from: 'memex-extension', ...message },
            location.origin,
        )

    window.addEventListener('message', async (event) => {
        const { data } = event
        if (event.source !== window || data?.to !== 'memex-extension') {
            return
        }
        if (data.type === 'hello') {
            toPage({ type: 'ready' })
            return
        }
        const response = await chrome.runtime.sendMessage({
            memexWebApp: data.body,
        })
        toPage({ type: 'response', id: data.id, response })
    })

    // Says when someone else is signed in, and not when a session is renewed
    chrome.storage.onChanged.addListener((changes, area) => {
        const change = area === 'local' && changes[SERVER_KEY]
        if (
            change &&
            change.oldValue?.session?.userId !==
                change.newValue?.session?.userId
        ) {
            toPage({ type: 'changed' })
        }
    })

    toPage({ type: 'ready' })
})()
