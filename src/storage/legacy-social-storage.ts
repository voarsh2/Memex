import {
    StorageModule,
    StorageModuleConfig,
} from '@worldbrain/storex-pattern-modules/ts'
import { COLLECTION_DEFINITIONS } from '@worldbrain/memex-common/ts/storage/modules/social-posts/constants'

/**
 * The social-posts feature is gone, but existing installs have these object
 * stores, and each of them introduced a database version. Without them
 * registered, every later version number shifts down and no longer matches
 * what users have on disk. Schema only; don't remove.
 */
export class LegacySocialStorage extends StorageModule {
    getConfig(): StorageModuleConfig {
        return { collections: COLLECTION_DEFINITIONS, operations: {} }
    }
}
