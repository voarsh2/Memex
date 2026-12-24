import type Storex from '@worldbrain/storex/ts'
import { ActionQueueStorage } from '@worldbrain/memex-common/ts/action-queue/storage'
import { PageFetchBacklogStorage } from 'src/page-fetch-backlog/background/storage'
import {
    MemexExtClientSyncLogStorage,
    MemexExtSyncInfoStorage,
} from 'src/sync/background/storage'
import { STORAGE_VERSIONS } from 'src/storage/constants'
import { LocalChangeLogSchema } from 'src/sync/local-change-log/storage'
import { LegacySocialStorage } from 'src/storage/legacy-social-storage'

export default class DeprecatedStorageModules {
    syncInfoStorage: MemexExtSyncInfoStorage
    clientSyncLogStorage: MemexExtClientSyncLogStorage
    pageFetchBacklogStorage: PageFetchBacklogStorage
    readwiseActionQueueStorage: ActionQueueStorage<any>
    socialStorage: LegacySocialStorage
    localChangeLogSchema: LocalChangeLogSchema

    constructor({ storageManager }: { storageManager: Storex }) {
        this.syncInfoStorage = new MemexExtSyncInfoStorage({ storageManager })
        this.clientSyncLogStorage = new MemexExtClientSyncLogStorage({
            storageManager,
        })
        this.pageFetchBacklogStorage = new PageFetchBacklogStorage({
            storageManager,
        })
        this.readwiseActionQueueStorage = new ActionQueueStorage({
            storageManager,
            collectionName: 'readwiseAction',
            versions: { initial: STORAGE_VERSIONS[22].version },
        })
        this.socialStorage = new LegacySocialStorage({ storageManager })
        this.localChangeLogSchema = new LocalChangeLogSchema({ storageManager })
    }
}
