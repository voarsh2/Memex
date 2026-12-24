import type firebase from 'firebase-admin'
import StorageManager from '@worldbrain/storex/ts'
import { FirestoreStorageBackend } from '@worldbrain/storex-backend-firestore'
import { registerModuleMapCollections } from '@worldbrain/storex-pattern-modules/ts'
import type { StorageModules } from './types'
import { PageUrlStoreStorageModule } from './page-url-store/storage'

function createStorageModules(storageManager: StorageManager): StorageModules {
    return {
        pageUrlStore: new PageUrlStoreStorageModule({
            storageManager,
        }),
    }
}

export async function setupStorage(deps: { storexBackend: StorageBackend }) {
    let storageManager = new StorageManager({
        backend: deps.storexBackend,
    })

    let modules = createStorageModules(storageManager)
    registerModuleMapCollections(storageManager.registry, modules)

    await storageManager.finishInitialization()

    return { storageManager, modules }
}
