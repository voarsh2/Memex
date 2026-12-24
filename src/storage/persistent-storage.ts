import StorageManager from '@worldbrain/storex/ts'
import {
    DexieStorageBackend,
    IndexedDbImplementation,
} from '@worldbrain/storex-backend-dexie/ts'
import { PERSISTENT_STORAGE_DB_NAME } from './database-constants'

export function createPersistentStorageManager(options: {
    idbImplementation: IndexedDbImplementation
}) {
    const backend = new DexieStorageBackend({
        dbName: PERSISTENT_STORAGE_DB_NAME,
        idbImplementation: options.idbImplementation,
    })

    return new StorageManager({ backend })
}
