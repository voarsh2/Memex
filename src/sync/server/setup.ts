import type StorageManager from '@worldbrain/storex'
import { dangerousPleaseBeSureDeleteAndRecreateDatabase } from 'src/storage/utils'
import type { PersonalCloudBackground } from 'src/personal-cloud/background'
import { SupabaseAuthService } from '@worldbrain/memex-common/ts/sync-server/auth'
import { SupabasePersonalCloudBackend } from './backend'
import { listenForChanges } from '@worldbrain/memex-common/ts/sync-server/live'
import { keepWorkerAlive } from 'src/util/service-worker-utils'
import { SupabaseMediaBackend, SupabasePdfUploads } from './media'
import { createServerSyncRemoteFunctions } from './remote'
import type { LocalPdfs } from 'src/pdf/background/local-pdfs'
import { ServerStateStore } from '@worldbrain/memex-common/ts/sync-server/store'

declare const chrome: any

/** Everything which talks to the user's own server */
export function createServerSync(deps: {
    getStorageManager: () => StorageManager
    getPersistentStorageManager: () => StorageManager
    getPersonalCloud: () => PersonalCloudBackground
    onPushed: () => void
    onFeedChange: () => void
    onCopiesChange: () => void
    keepServerCopies: (remove: () => Promise<void>) => Promise<void>
    getPdfs: () => Pick<
        LocalPdfs,
        'find' | 'read' | 'store' | 'skipOld' | 'markUnsent' | 'uploadToAccount'
    >
}) {
    const store = new ServerStateStore(chrome.storage.local)
    const auth = new SupabaseAuthService({ store })
    const backend = new SupabasePersonalCloudBackend({
        auth,
        store,
        onPushed: () => {
            deps.onPushed()
            // PDFs which did not get there, without holding the push up
            deps.getPdfs()
                .uploadToAccount()
                .catch((err) => console.warn('Could not upload PDFs', err))
        },
        getStorageManager: deps.getStorageManager,
        getPersistentStorageManager: deps.getPersistentStorageManager,
        getPdfs: deps.getPdfs,
        getPendingActions: () =>
            deps.getPersonalCloud().actionQueue.pendingActionCount,
        listen: listenForChanges,
        onFeedChange: deps.onFeedChange,
        onCopiesChange: deps.onCopiesChange,
        getDeviceId: () =>
            deps.getPersonalCloud().options.settingStore.get('deviceId'),
        beforeFirstUpload: () => deps.getPdfs().markUnsent(),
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

    /**
     * The pages the server finds for a query. None without a sign-in, or when
     * the server cannot say soon: what is on the device is searched regardless
     */
    const searchPages = async (query: string): Promise<string[]> => {
        try {
            const access = await auth.getAccess()
            return access
                ? await access.client.searchPages(
                      access.token,
                      query,
                      AbortSignal.timeout(3000),
                  )
                : []
        } catch (err) {
            console.warn('Could not search the server', err)
            return []
        }
    }

    return {
        auth,
        backend,
        searchPages,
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
            countPendingDownloads: async () =>
                (await backend.countPendingUpdates({})) ?? 0,
            keepServerCopies: (remove) =>
                keepWorkerAlive(deps.keepServerCopies(remove), {
                    runtimeAPI: chrome.runtime,
                }),
            forgetAccounts: async () => {
                await backend.forgetAccounts()
                const { settingStore } = deps.getPersonalCloud().options
                // Or the next account's earlier changes would be skipped
                for (const key of ['lastSeen', 'lastSyncUpload'] as const) {
                    await settingStore.set(key, null)
                }
            },
        }),
    }
}
