import StorageManager from '@worldbrain/storex/ts'
import {
    DexieStorageBackend,
    IndexedDbImplementation,
} from '@worldbrain/storex-backend-dexie/ts'
import textStemmer from '@worldbrain/memex-stemmer/ts'
import { PERSISTENT_STORAGE_DB_NAME } from './database-constants'

const TERMS_VERSION = 1
const TERMS_FILLED = 'pageVersions.termsVersion'

/** Copies kept before their words were indexed get theirs, once */
export async function fillCopyTerms(
    storageManager: StorageManager,
    store: Pick<chrome.storage.StorageArea, 'get' | 'set'>,
) {
    if ((await store.get(TERMS_FILLED))[TERMS_FILLED] === TERMS_VERSION) {
        return
    }
    const backend = storageManager.backend as DexieStorageBackend
    await backend.dexieInstance
        .table('pageVersions')
        .filter((copy) => !copy._text_terms && !!copy.text)
        .modify((copy) => {
            copy._text_terms = [...textStemmer(copy.text)]
        })
    await store.set({ [TERMS_FILLED]: TERMS_VERSION })
}

export function createPersistentStorageManager(options: {
    idbImplementation: IndexedDbImplementation
}) {
    const backend = new DexieStorageBackend({
        dbName: PERSISTENT_STORAGE_DB_NAME,
        idbImplementation: options.idbImplementation,
        stemmer: textStemmer,
    })

    return new StorageManager({ backend })
}
