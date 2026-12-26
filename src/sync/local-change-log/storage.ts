import {
    StorageModule,
    StorageModuleConfig,
} from '@worldbrain/storex-pattern-modules/ts'
import { STORAGE_VERSIONS } from '@worldbrain/memex-common/ts/browser-extension/storage/versions'

export const CHANGE_LOG_TABLE = 'localChangeLog'
export const CHECKPOINT_TABLE = 'localSyncCheckpoint'

/**
 * Tables added at STORAGE_VERSIONS[40]. The sync server backend keeps its
 * device ID, record keys and upload marks in the checkpoint table. The log
 * table is unused: it stays because existing databases already have it.
 */
export class LocalChangeLogSchema extends StorageModule {
    getConfig(): StorageModuleConfig {
        const version = STORAGE_VERSIONS[40].version
        return {
            collections: {
                [CHANGE_LOG_TABLE]: {
                    version,
                    fields: {
                        collection: { type: 'string' },
                        key: { type: 'json' },
                        operation: { type: 'string' },
                        changedWhen: { type: 'timestamp' },
                    },
                    indices: [
                        { field: 'id', pk: true, autoInc: true },
                        { field: ['collection', 'key'] },
                    ],
                    backup: false,
                    watch: false,
                },
                [CHECKPOINT_TABLE]: {
                    version,
                    fields: {
                        consumer: { type: 'string' },
                        cursor: { type: 'int' },
                    },
                    indices: [{ field: 'consumer', pk: true }],
                    backup: false,
                    watch: false,
                },
            },
            operations: {},
        }
    }
}
