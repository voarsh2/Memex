import * as Global from './global'
import { runInBackground } from 'src/util/webextensionRPC'
import { ContentScriptsInterface } from '../background/types'

// The manifest and the background's on-demand injection can both run this file
// in the same tab (the background's ping fails while we're still starting up).
// Only boot once per live extension context. After an extension reload the old
// copy's runtime loses its id, so the new one is allowed to start.
const runtime = chrome.runtime
const instance = globalThis as { __memexIsContentScriptAlive?: () => boolean }
if (!instance.__memexIsContentScriptAlive?.()) {
    instance.__memexIsContentScriptAlive = () => Boolean(runtime.id)
    // Ensure RPC is set up first by calling main early
    Global.main()
}

const contentScriptsBG = runInBackground<ContentScriptsInterface<'caller'>>()

// auto-reload the old memex.garden homepage that had caching issues

if (window.location.href.includes('memex.garden')) {
    let maxTries = 20
    let tries = 0

    let checkCondition = async function () {
        if (tries >= maxTries) {
            clearInterval(checkInterval)
            return
        }
        if (document.getElementById('___gatsby')) {
            await contentScriptsBG.reloadTab({ bypassCache: true })
            // Clear the interval once the condition is met to stop further checking.
            clearInterval(checkInterval)
            return
        }

        if (document.getElementById('main')) {
            clearInterval(checkInterval)
        }
        tries++
    }

    // Execute immediately for the first time
    setTimeout(checkCondition, 0)

    // Start interval after the first immediate check
    let checkInterval = setInterval(checkCondition, 50)
}

// load regular content script global file
// Global.main()  // Already called above
