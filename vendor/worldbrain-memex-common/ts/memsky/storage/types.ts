import type { StorageModule } from '@worldbrain/storex-pattern-modules/ts'
import type { PageUrlStoreStorageModuleInterface } from './page-url-store/types'

export interface StorageModules extends Record<string, StorageModule> {
    pageUrlStore: PageUrlStoreStorageModuleInterface
}
