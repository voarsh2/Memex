import type StorageManager from '@worldbrain/storex'
import { dangerousPleaseBeSureDeleteAndRecreateDatabase } from 'src/storage/utils'
import type { PersonalCloudBackground } from 'src/personal-cloud/background'
import { SupabaseAuthService } from '@worldbrain/memex-common/ts/sync-server/auth'
import { SupabasePersonalCloudBackend } from './backend'
import { listenForChanges } from '@worldbrain/memex-common/ts/sync-server/live'
import { SupabaseMediaBackend, SupabasePdfUploads } from './media'
import { createServerSyncRemoteFunctions } from './remote'
import { ServerStateStore } from '@worldbrain/memex-common/ts/sync-server/store'

declare const chrome: any

/** Everything which talks to the user's own server */
export function createServerSync(deps: {
    getStorageManager: () => StorageManager
    getPersistentStorageManager: () => StorageManager
    getPersonalCloud: () => PersonalCloudBackground
    onPushed: () => void
    onFeedChange: () => void
}) {
    const store = new ServerStateStore(chrome.storage.local)
    const auth = new SupabaseAuthService({ store })
    const backend = new SupabasePersonalCloudBackend({
        auth,
        store,
        onPushed: deps.onPushed,
        getStorageManager: deps.getStorageManager,
        getPersistentStorageManager: deps.getPersistentStorageManager,
        getPendingActions: () =>
            deps.getPersonalCloud().actionQueue.pendingActionCount,
        listen: listenForChanges,
        onFeedChange: deps.onFeedChange,
        getDeviceId: () =>
            deps.getPersonalCloud().options.settingStore.get('deviceId'),
    })

    /** Empties the device, to be filled from the account. Restarts */
    const replaceDeviceData = async () => {
        // As restoring a backup does: nothing is recorded as deleted
        await dangerousPleaseBeSureDeleteAndRecreateDatabase(
            deps.getStorageManager(),
        )
        await dangerousPleaseBeSureDeleteAndRecreateDatabase(
            deps.getPersistentStorageManager(),
        )
        const stored = await chrome.storage.local.get(null)
        await chrome.storage.local.remove(
            Object.keys(stored).filter((key) =>
                key.startsWith('pageIndexing.'),
            ),
        )
        // Or its own earlier changes would not be sent back to it
        const { settingStore } = deps.getPersonalCloud().options
        for (const key of ['deviceId', 'lastSeen', 'lastSyncUpload'] as const) {
            await settingStore.set(key, null)
        }
        setTimeout(() => chrome.runtime.reload(), 500)
    }

    return {
        auth,
        backend,
        mediaBackend: new SupabaseMediaBackend({ auth, backend }),
        pdfUploads: new SupabasePdfUploads({ auth, backend }),
        remoteFunctions: createServerSyncRemoteFunctions({
            auth,
            store,
            replaceDeviceData,
            getPersonalCloud: deps.getPersonalCloud,
            getOtherAccount: () => backend.otherAccount(),
            addDataToAccount: () => backend.addDataToAccount(),
            invalidatePushes: () => backend.invalidatePushes(),
        }),
    }
}
