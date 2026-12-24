import { EventEmitter } from 'events'
import type TypedEventEmitter from 'typed-emitter'
import createResolvable from '@josephg/resolvable'
import type StorageManager from '@worldbrain/storex/ts'
import type { getAuth } from 'firebase/auth'
import type {
    getStorage,
    ref,
    uploadString,
    uploadBytes,
    getDownloadURL,
} from 'firebase/storage'
import type {
    PersonalCloudBackend,
    PersonalCloudService,
    PersonalCloudUpdatePushBatch,
    PersonalCloudUpdateBatch,
    UploadClientUpdatesResult,
    PersonalCloudDeviceId,
    PersonalCloudBackendEvents,
    CountChangesStatus,
    CountChangesParams,
    DownloadClientUpdates,
    SyncTriggerSetup,
    PersonalCloudMediaBackend,
    StreamUpdatesOpts,
} from './types'
import { writeMediaChange } from './utils'
import type { PersonalDataChange } from '../../web-interface/types/storex-generated/personal-cloud'
import type { PersonalDeviceType } from '../storage/types'

export interface CloudBackendFirebaseDeps {
    ref: typeof ref
    getAuth: typeof getAuth
    getStorage: typeof getStorage
    uploadBytes: typeof uploadBytes
    uploadString: typeof uploadString
    getDownloadURL: typeof getDownloadURL
}

export default class FirebasePersonalCloudBackend implements PersonalCloudBackend {
    events = new EventEmitter() as TypedEventEmitter<PersonalCloudBackendEvents>
    private newUpdateAdded = createResolvable()
    private continuousSyncCleanedUp = false

    constructor(
        public options: {
            firebase: CloudBackendFirebaseDeps
            getCurrentSchemaVersion: () => Date
            getClientDeviceType: () => PersonalDeviceType
            serverStorageManager: StorageManager
            personalCloudService: PersonalCloudService
            authChanges: () => AsyncIterableIterator<unknown>
            getLastUpdateProcessedTime: () => Promise<number | null>
            getLastCollectionDataProcessedTime: () => Promise<number | null>
            getDeviceId(): Promise<PersonalCloudDeviceId | null>
            // NOTE: Currently only used in MV2 builds, allowing us to trigger sync on Firestore changes
            setupSyncTriggerListener?: SyncTriggerSetup
        },
    ) {}

    async *countChanges(
        params: CountChangesParams,
    ): AsyncIterableIterator<CountChangesStatus> {
        const storageManager = this.options.serverStorageManager

        let changeCount = 0
        let startTime = (await this.options.getLastUpdateProcessedTime()) ?? 0
        const chunkSize = 100
        while (true) {
            const changes: PersonalDataChange[] =
                await storageManager.operation(
                    'findObjects',
                    'personalDataChange',
                    {
                        user: params.userReference.id,
                        createdWhen: { $gt: startTime },
                    },
                    { order: [['createdWhen', 'asc']], limit: 100 },
                )

            changeCount += changes.length
            const maybeHasMore = changes.length >= chunkSize
            yield { final: !maybeHasMore, totalCount: changeCount }
            if (!maybeHasMore) {
                break
            }

            const lastChange = changes[changes.length - 1]
            startTime = lastChange.createdWhen
        }
    }

    async pushUpdates(
        updates: PersonalCloudUpdatePushBatch,
    ): Promise<UploadClientUpdatesResult> {
        const deviceId = await this.options.getDeviceId()
        return this.options.personalCloudService.uploadClientUpdates({
            updates,
            deviceId,
        })
    }

    countPendingUpdates: PersonalCloudBackend['countPendingUpdates'] = async (
        params,
    ) => {
        const {
            getDeviceId,
            getClientDeviceType,
            getCurrentSchemaVersion,
            getLastUpdateProcessedTime,
        } = this.options

        let lastSeen =
            params.startTime ?? (await getLastUpdateProcessedTime()) ?? 0
        const deviceId = await getDeviceId()
        if (!deviceId) {
            throw new Error('Could not get device ID - needed to query count')
        }

        return this.options.personalCloudService.countPendingClientUpdates({
            startTime: lastSeen,
            clientSchemaVersion: getCurrentSchemaVersion(),
            clientDeviceType: getClientDeviceType(),
            filterByCollectionNames: params.collectionNames,
            deviceId,
        })
    }

    private async *downloadUpdates(params?: {
        startTime?: number
    }): AsyncIterableIterator<DownloadClientUpdates> {
        const {
            firebase,
            getDeviceId,
            getClientDeviceType,
            getCurrentSchemaVersion,
            personalCloudService,
            getLastUpdateProcessedTime,
        } = this.options

        if (!firebase.getAuth().currentUser) {
            return
        }

        let lastSeen =
            params?.startTime ?? (await getLastUpdateProcessedTime()) ?? 0

        while (true) {
            const deviceId = await getDeviceId()
            if (!deviceId) {
                break
            }

            const result = await personalCloudService.downloadClientUpdates({
                startTime: lastSeen,
                clientSchemaVersion: getCurrentSchemaVersion(),
                clientDeviceType: getClientDeviceType(),
                deviceId,
            })
            yield result
            lastSeen = result.lastSeen

            this.events.emit('incomingChangesProcessed', {
                count: result.changesProcessed - result.ownChangesProcessed,
            })
            if (!result.maybeHasMore) {
                break
            }
        }
    }

    async *streamCollectionData({
        collectionNames,
        startTime,
    }: Parameters<
        PersonalCloudBackend['streamCollectionData']
    >[0]): AsyncIterableIterator<DownloadClientUpdates> {
        const {
            firebase,
            getDeviceId,
            getClientDeviceType,
            getCurrentSchemaVersion,
            personalCloudService,
            getLastCollectionDataProcessedTime,
        } = this.options

        if (!firebase.getAuth().currentUser) {
            return
        }

        let lastSeen =
            startTime ?? (await getLastCollectionDataProcessedTime()) ?? 0
        const deviceId = await getDeviceId()

        while (true) {
            const result = await personalCloudService.downloadClientUpdates({
                startTime: lastSeen,
                clientSchemaVersion: getCurrentSchemaVersion(),
                clientDeviceType: getClientDeviceType(),
                filterByCollectionNames: collectionNames,
                deviceId,
            })
            yield result
            lastSeen = result.lastSeen

            this.events.emit('incomingChangesProcessed', {
                count: result.changesProcessed - result.ownChangesProcessed,
            })
            if (!result.maybeHasMore) {
                break
            }
        }
    }

    async bulkDownloadUpdates(params?: {
        startTime?: number
    }): Promise<DownloadClientUpdates> {
        const batch: PersonalCloudUpdateBatch = []
        let lastSeen: number = 0
        for await (const result of this.downloadUpdates(params)) {
            batch.push(...result.batch)
            lastSeen = result.lastSeen
        }
        return { batch, lastSeen }
    }

    triggerSyncContinuation() {
        if (!this.continuousSyncCleanedUp) {
            this.newUpdateAdded.resolve()
        }
    }

    async *streamUpdates({
        mode,
        startTime,
        skipInvocationOnUserChange,
    }: StreamUpdatesOpts): AsyncIterableIterator<DownloadClientUpdates> {
        let cleanup = async () => {}

        const setup = async () => {
            this.continuousSyncCleanedUp = false
            this.newUpdateAdded = createResolvable()

            let unsubscribe = () => {}
            if (this.options.setupSyncTriggerListener) {
                const lastProcessed =
                    startTime ??
                    (await this.options.getLastUpdateProcessedTime()) ??
                    0

                const listener = this.options.setupSyncTriggerListener(
                    lastProcessed,
                    this.options.getDeviceId,
                    (changeCount) => {
                        this.events.emit('incomingChangesPending', {
                            changeCountDelta: changeCount,
                        })
                        this.triggerSyncContinuation()
                    },
                )
                unsubscribe = listener?.unsubscribe ?? (() => {})
            }

            if (!this.options.firebase.getAuth().currentUser) {
                cleanup = async () => {}
                return
            }

            cleanup = async () => {
                this.continuousSyncCleanedUp = true
                unsubscribe()
            }
        }

        await setup()
        if (mode === 'single-invocation') {
            yield* this.downloadUpdates({ startTime })
        } else if (mode === 'continuous-invocation') {
            const userChanges = this.options.authChanges()
            while (true) {
                const event = await Promise.race([
                    this.newUpdateAdded.then(() => 'added' as 'added'),
                    userChanges
                        .next()
                        .then(() => 'user-change' as 'user-change'),
                ])

                if (event === 'user-change') {
                    await cleanup()
                    await setup()
                    if (!skipInvocationOnUserChange) {
                        yield* this.downloadUpdates()
                    }
                } else if (event === 'added') {
                    // Immediately refresh new update resolvable so any new updates coming in will be picked up when we loop back around to the Promise.race
                    this.newUpdateAdded = createResolvable()
                    let waitSeconds = 3
                    while (true) {
                        try {
                            yield* this.downloadUpdates()
                            break
                        } catch (err) {
                            await new Promise((resolve) =>
                                setTimeout(resolve, waitSeconds * 1000),
                            )
                            waitSeconds *= waitSeconds
                        }
                    }
                }
            }
        }
    }
}

export class FirebasePersonalCloudMediaBackend implements PersonalCloudMediaBackend {
    constructor(
        public options: {
            firebase: CloudBackendFirebaseDeps
            serverStorageManager: StorageManager
        },
    ) {}

    uploadToMedia: PersonalCloudMediaBackend['uploadToMedia'] = async (
        params,
    ) => {
        const { firebase, serverStorageManager } = this.options
        const userId = firebase.getAuth().currentUser?.uid
        if (!userId) {
            throw new Error(
                `User tried to upload to storage without being logged in`,
            )
        }

        let { mediaPath } = params
        if (mediaPath.startsWith('/')) {
            mediaPath = mediaPath.slice(1)
        }
        const ref = firebase.ref(firebase.getStorage(), mediaPath)
        if (typeof params.mediaObject === 'string') {
            await firebase.uploadString(ref, params.mediaObject, 'raw', {
                contentType: params.contentType ?? 'text/plain',
            })
        } else {
            await firebase.uploadBytes(ref, params.mediaObject)
        }
        await writeMediaChange({
            ...params,
            storageManager: serverStorageManager,
            userId,
        })
    }

    downloadFromMedia: PersonalCloudMediaBackend['downloadFromMedia'] = async (
        params,
    ) => {
        const { firebase } = this.options
        let { path } = params
        if (path.startsWith('/')) {
            path = path.slice(1)
        }
        const ref = firebase.ref(firebase.getStorage(), path)
        const downloadUrl = await firebase.getDownloadURL(ref)
        if (!downloadUrl) {
            return null
        }

        const response = await fetch(downloadUrl)
        const blob = await response.blob()
        return blob
    }
}
