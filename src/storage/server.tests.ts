import type StorageManager from '@worldbrain/storex'
import type { StorageMiddleware } from '@worldbrain/storex/ts/types/middleware'
import { DexieStorageBackend } from '@worldbrain/storex-backend-dexie'
import inMemory from '@worldbrain/storex-backend-dexie/ts/in-memory'
import type { ServerStorage } from './types'
import { createStorageManager, createServerStorage } from './server'

export function createMemoryServerStorage(options?: {
    setupMiddleware?(manager: StorageManager): StorageMiddleware[]
}): Promise<ServerStorage> {
    const backend = new DexieStorageBackend({
        dbName: 'server',
        idbImplementation: inMemory(),
        legacyMemexCompatibility: true,
    })
    const storageManager = createStorageManager(backend, options)

    return createServerStorage(storageManager, {
        autoPkType: 'number',
        skipApplicationLayer: true,
    })
}

/**
 * The Firestore-emulator variant went away with the Firebase backend, so
 * tests always run against the in-memory server storage.
 */
export const createTestServerStorage = createMemoryServerStorage
