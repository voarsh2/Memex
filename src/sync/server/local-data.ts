import { CLOUD_SYNCED_COLLECTIONS } from 'src/personal-cloud/background/constants'
import { PERSISTENT_STORAGE_COLLECTIONS } from 'src/storage/constants'

export interface LocalAccountStorage {
    registry: {
        collections: Record<string, unknown>
    }
    collection(name: string): {
        countObjects(query: Record<string, unknown>): Promise<number>
    }
}

export const ACCOUNT_OWNED_NORMAL_COLLECTIONS = [
    ...new Set([...CLOUD_SYNCED_COLLECTIONS, 'favIcons']),
]

export const ACCOUNT_OWNED_PERSISTENT_COLLECTIONS = Object.values(
    PERSISTENT_STORAGE_COLLECTIONS,
)

export interface LocalAccountDataDependencies {
    storage: LocalAccountStorage
    persistentStorage: LocalAccountStorage
    getPendingActions: () => number | Promise<number>
}

/**
 * Whether an account switch would leave account-owned data behind.
 *
 * The normal collection list is the sync manifest, rather than a second
 * hand-maintained copy. Persistent page content and queued sync actions live
 * outside that manifest and are checked explicitly.
 */
export async function hasLocalAccountData(
    deps: LocalAccountDataDependencies,
): Promise<boolean> {
    const hasObjects = async (
        storage: LocalAccountStorage,
        collection: string,
    ) => {
        if (!storage.registry.collections[collection]) {
            return false
        }
        return (await storage.collection(collection).countObjects({})) > 0
    }

    for (const collection of ACCOUNT_OWNED_NORMAL_COLLECTIONS) {
        if (await hasObjects(deps.storage, collection)) {
            return true
        }
    }
    for (const collection of ACCOUNT_OWNED_PERSISTENT_COLLECTIONS) {
        if (await hasObjects(deps.persistentStorage, collection)) {
            return true
        }
    }
    return (await deps.getPendingActions()) > 0
}
