import type StorageManager from '@worldbrain/storex/ts'
import type { SharedSyncLogStorage } from '@worldbrain/storex-sync/ts/shared-sync-log/storex'
import type { FunctionsBackendStorageModules } from '../firebase-backend/types'

export type AutoPk = number | string
export interface IdField {
    id: AutoPk
}

export type ServerStorageModules = Omit<
    FunctionsBackendStorageModules,
    'analytics'
>

export type ServerStorage = {
    manager: StorageManager
    modules: ServerStorageModules & {
        sharedSyncLog: SharedSyncLogStorage
    }
}
