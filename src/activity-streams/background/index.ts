import StorageManager from '@worldbrain/storex/ts'
import StorexActivityStreamsStorage from '@worldbrain/memex-common/ts/activity-streams/storage'
import { ActivityStreamsService } from '@worldbrain/memex-common/ts/activity-streams/types'
import { ActivityStreamsStorage } from '@worldbrain/memex-common/ts/activity-streams/storage/types'

export default class ActivityStreamsBackground {
    backend: ActivityStreamsService
    storage: {
        remote: ActivityStreamsStorage
    }

    constructor(
        public options: {
            storageManager: StorageManager
            backend: ActivityStreamsService
        },
    ) {
        this.storage = {
            remote: new StorexActivityStreamsStorage({
                storageManager: options.storageManager,
            }),
        }
        this.backend = options.backend
    }
}
