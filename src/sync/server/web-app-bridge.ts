import {
    SERVER_SYNC_STORAGE_KEY,
    ServerState,
} from '@worldbrain/memex-common/ts/sync-server/store'

const SCRIPT_ID = 'web-app-bridge'

/**
 * Lets the web app of one's own server talk to the extension, so that the two
 * share a sign-in, by adding public/web-app-bridge.js to its address
 */
export async function bridgeWebApp(api: typeof chrome = chrome) {
    let last: Promise<void> = Promise.resolve()
    const register = async (state?: ServerState) => {
        const webUrl = state?.server?.webUrl
        const registered = await api.scripting.getRegisteredContentScripts({
            ids: [SCRIPT_ID],
        })
        if (registered.length) {
            await api.scripting.unregisterContentScripts({ ids: [SCRIPT_ID] })
        }
        if (webUrl) {
            await api.scripting.registerContentScripts([
                {
                    id: SCRIPT_ID,
                    matches: [`${webUrl}/*`],
                    js: ['web-app-bridge.js'],
                    allFrames: true,
                    runAt: 'document_start',
                },
            ])
            // Registering only covers pages loaded from now on. A tab already
            // open would not share a sign-in or a logout until reloaded, which
            // memex.social, messaging the extension itself, never needed
            const open = await api.tabs.query({ url: `${webUrl}/*` })
            for (const { id } of open) {
                await api.scripting
                    .executeScript({
                        target: { tabId: id, allFrames: true },
                        files: ['web-app-bridge.js'],
                    })
                    .catch((err) => console.error(err))
            }
        }
    }
    // One at a time, as the same script can't be registered twice
    const update = (state?: ServerState) => {
        last = last
            .then(() => register(state))
            .catch((err) => console.error(err))
        return last
    }
    api.storage.onChanged.addListener((changes, area) => {
        const change = area === 'local' && changes[SERVER_SYNC_STORAGE_KEY]
        const before = change?.oldValue as ServerState
        const after = change?.newValue as ServerState
        if (change && before?.server?.webUrl !== after?.server?.webUrl) {
            void update(after)
        }
    })
    const stored = await api.storage.local.get(SERVER_SYNC_STORAGE_KEY)
    await update(stored[SERVER_SYNC_STORAGE_KEY] as ServerState)
}
