/** What the settings screen needs; signing in uses the existing screens */
import type { PersonalCloudBackground } from 'src/personal-cloud/background'
import type { SupabaseAuthService } from '@worldbrain/memex-common/ts/sync-server/auth'
import type { ServerStateStore } from '@worldbrain/memex-common/ts/sync-server/store'
import type { ServerAddress } from '@worldbrain/memex-common/ts/sync-server/client'

export interface ServerSyncStatus {
    server?: ServerAddress
    email?: string
    lastSyncedAt?: number
    /** Changes queued by the sync engine and not yet sent */
    pending?: number
    error?: string
    /** Set while waiting to be told what to do with another account's data */
    otherAccount?: { email?: string }
}

export type AccountSwitchChoice = 'add' | 'replace'

export interface ServerSyncInterface {
    getServerSyncStatus(): Promise<ServerSyncStatus>
    setSyncServer(server: ServerAddress): Promise<ServerSyncStatus>
    resolveAccountSwitch(choice: AccountSwitchChoice): Promise<void>
}

export function createServerSyncRemoteFunctions(deps: {
    auth: SupabaseAuthService
    store: ServerStateStore
    getPersonalCloud: () => PersonalCloudBackground
    getOtherAccount: () => Promise<{ email?: string } | null>
    addDataToAccount: () => Promise<void>
    invalidatePushes: () => void
    /** Empties the device, to be filled from the account. Restarts */
    replaceDeviceData: () => Promise<void>
}): ServerSyncInterface {
    const getServerSyncStatus = async () => {
        const state = await deps.store.load()
        const engine = deps.getPersonalCloud()
        return {
            server: state.server,
            email: state.session?.email,
            lastSyncedAt:
                await engine.options.settingStore.get('lastSyncUpload'),
            pending: engine.actionQueue.pendingActionCount,
            error: state.error,
            otherAccount: (await deps.getOtherAccount()) ?? undefined,
        }
    }
    return {
        getServerSyncStatus,
        resolveAccountSwitch: async (choice) => {
            if (!(await deps.getOtherAccount())) {
                return
            }
            deps.invalidatePushes()
            if (choice === 'replace') {
                await deps.replaceDeviceData()
                return
            }
            await deps.addDataToAccount()
            await deps.getPersonalCloud().startSync()
        },
        setSyncServer: async (server) => {
            try {
                await deps.auth.setServer(server)
            } catch (err) {
                return {
                    ...(await getServerSyncStatus()),
                    error: err.message,
                }
            }
            return getServerSyncStatus()
        },
    }
}
