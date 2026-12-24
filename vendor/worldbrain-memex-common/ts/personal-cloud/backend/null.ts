import { EventEmitter } from 'events'
import type TypedEventEmitter from 'typed-emitter'
import type {
    PersonalCloudBackend,
    CountChangesStatus,
    PersonalCloudBackendEvents,
    DownloadClientUpdates,
    PersonalCloudMediaBackend,
} from './types'

export class NullPersonalCloudBackend implements PersonalCloudBackend {
    events = new EventEmitter() as TypedEventEmitter<PersonalCloudBackendEvents>

    constructor() {}

    async *countChanges(): AsyncIterableIterator<CountChangesStatus> {
        yield { final: true, totalCount: 0 }
    }

    countPendingUpdates: PersonalCloudBackend['countPendingUpdates'] = async () => {
        return 0
    }

    pushUpdates: PersonalCloudBackend['pushUpdates'] = async (updates) => {
        return { clientInstructions: [] }
    }

    async bulkDownloadUpdates(): Promise<DownloadClientUpdates> {
        return { batch: [], lastSeen: -1 }
    }

    streamCollectionData: PersonalCloudBackend['streamCollectionData'] = async function* () {
        await new Promise(() => ({}))
    }

    async *streamUpdates(): AsyncIterableIterator<DownloadClientUpdates> {
        await new Promise(() => ({}))
    }

    triggerSyncContinuation(): void {}
}

export class NullPersonalCloudMediaBackend
    implements PersonalCloudMediaBackend {
    uploadToMedia: PersonalCloudMediaBackend['uploadToMedia'] = async (
        params,
    ) => {}

    downloadFromMedia: PersonalCloudMediaBackend['downloadFromMedia'] = async (
        params,
    ) => {
        return null
    }
}
