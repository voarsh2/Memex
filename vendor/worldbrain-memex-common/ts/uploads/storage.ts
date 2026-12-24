import {
    StorageModule,
    StorageModuleConfig,
} from '@worldbrain/storex-pattern-modules/ts'
import { STORAGE_VERSIONS } from '../web-interface/storage/versions'

export class UploadsStorage extends StorageModule {
    getConfig(): StorageModuleConfig {
        return {
            collections: {
                uploadAuditLogEntry: {
                    version: STORAGE_VERSIONS[19].date,
                    fields: {
                        createdWhen: { type: 'timestamp' },
                        uploadType: { type: 'string' },
                        uploadId: { type: 'string' },
                        status: { type: 'string' },
                    },
                    relationships: [{ childOf: 'user' }],
                    indices: [],
                },
            },
            operations: {},
        }
    }
}
