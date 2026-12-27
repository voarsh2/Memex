import { setSelfHostedWebUrl } from '@worldbrain/memex-common/ts/content-sharing/utils'
import {
    SERVER_SYNC_STORAGE_KEY,
    ServerState,
} from '@worldbrain/memex-common/ts/sync-server/store'

/**
 * Links to what is shared open the web app of one's own server, once its
 * address is set. Called in each part of the extension which makes links
 */
export async function followWebAppAddress(
    storage: typeof chrome.storage = chrome.storage,
) {
    const use = (state?: ServerState) =>
        setSelfHostedWebUrl(state?.server?.webUrl)
    storage.onChanged.addListener((changes, area) => {
        if (area === 'local' && SERVER_SYNC_STORAGE_KEY in changes) {
            use(changes[SERVER_SYNC_STORAGE_KEY].newValue as ServerState)
        }
    })
    const stored = await storage.local.get(SERVER_SYNC_STORAGE_KEY)
    use(stored[SERVER_SYNC_STORAGE_KEY] as ServerState)
}
