import type TypedEventEmitter from 'typed-emitter'
import type StorageManager from '@worldbrain/storex/ts'
import createResolvable from '@josephg/resolvable'
import type fetch from 'node-fetch'
import type {
    FunctionsBackendStorage,
    FunctionsBackendServices,
    FunctionsConfigGetter,
    ExceptionCapturer,
} from '../../firebase-backend/types'
import {
    PersonalCloudBackend,
    PersonalCloudUpdateBatch,
    PersonalCloudUpdateType,
    UploadToMediaParams,
    PersonalCloudDeviceId,
    PersonalCloudBackendEvents,
    CountChangesStatus,
    DownloadClientUpdates,
    PersonalCloudMediaBackend,
} from './types'
import { uploadClientUpdates, downloadClientUpdates } from './translation-layer'
import { writeMediaChange } from './utils'
import { EventEmitter } from 'events'
import type { PersonalDeviceType } from '../storage/types'

export class StorexPersonalCloudBackend implements PersonalCloudBackend {
    events = new EventEmitter() as TypedEventEmitter<PersonalCloudBackendEvents>

    _forceUpdateCheck = createResolvable<void>()
    _streamIteration = createResolvable<void>()

    constructor(
        public options: {
            getConfig: FunctionsConfigGetter
            storageManager: StorageManager
            storageModules: Pick<
                FunctionsBackendStorage['modules'],
                'contentSharing' | 'users'
            >
            getSqlStorageMananager?(): Promise<StorageManager>
            services: Pick<
                FunctionsBackendServices,
                'activityStreams' | 'pushMessaging'
            >
            clientSchemaVersion: Date
            clientDeviceType: PersonalDeviceType
            view: PersonalCloudView
            getUserId: () => Promise<number | string | null>
            getDeviceId(): Promise<PersonalCloudDeviceId>
            getNow(): number
            useDownloadTranslationLayer?: boolean
            disableFailsafes?: boolean
            autoPkType?: 'string' | 'number'
            captureException: ExceptionCapturer
            fetch: typeof fetch
        },
    ) {}

    async *countChanges(): AsyncIterableIterator<CountChangesStatus> {
        yield { final: true, totalCount: 0 }
    }

    async countPendingUpdates(params: {
        collectionNames?: string[]
        startTime?: number
    }): Promise<number> {
        return 0 // TODO: Implement
    }

    pushUpdates: PersonalCloudBackend['pushUpdates'] = async (updates) => {
        const userId = await this.options.getUserId()
        if (!userId) {
            throw new Error(`User tried to push update without being logged in`)
        }

        const { clientInstructions } = await uploadClientUpdates({
            storageManager: this.options.storageManager,
            storageModules: this.options.storageModules,
            getSqlStorageMananager: this.options.getSqlStorageMananager,
            services: this.options.services,
            getNow: this.options.getNow,
            userId,
            updates,
            disableFailsafes: this.options.disableFailsafes,
            captureException: this.options.captureException,
            autoPkType: this.options.autoPkType,
            getConfig: this.options.getConfig,
            fetch: this.options.fetch,
        })
        await this.options.view.pushUpdates(updates)
        return { clientInstructions }
    }

    private async *downloadTranslationLayerUpdates(
        userId: number | string,
    ): AsyncIterableIterator<DownloadClientUpdates> {
        let lastSeen = 0
        while (true) {
            const {
                batch,
                lastSeen: newLastSeen,
                maybeHasMore,
            } = await downloadClientUpdates({
                storageManager: this.options.storageManager,
                clientSchemaVersion: this.options.clientSchemaVersion,
                clientDeviceType: this.options.clientDeviceType,
                getNow: this.options.getNow,
                userId,
                disableFailsafes: this.options.disableFailsafes,
                captureException: this.options.captureException,
                startTime: lastSeen,
                getConfig: this.options.getConfig,
                fetch: this.options.fetch,
            })
            lastSeen = newLastSeen
            yield { batch, lastSeen }
            if (!maybeHasMore) {
                break
            }
        }
    }

    triggerSyncContinuation(): void {}

    async bulkDownloadUpdates(): Promise<DownloadClientUpdates> {
        const userId = await this.options.getUserId()
        if (!userId) {
            throw new Error(`User tried to push update without being logged in`)
        }
        const batch: PersonalCloudUpdateBatch = []
        let lastSeen = -1

        if (!this.options.useDownloadTranslationLayer) {
            for await (const updates of this.options.view.streamObjects()) {
                batch.push(...updates)
            }
            return { batch, lastSeen }
        }

        for await (const result of this.downloadTranslationLayerUpdates(
            userId,
        )) {
            batch.push(...result.batch)
            lastSeen = result.lastSeen
        }
        return { batch, lastSeen }
    }

    streamCollectionData: PersonalCloudBackend['streamCollectionData'] =
        async function* ({
            collectionNames,
        }): AsyncIterableIterator<DownloadClientUpdates> {
            const userId = await this.options.getUserId()
            if (!userId) {
                throw new Error(
                    `User tried to push update without being logged in`,
                )
            }

            if (!this.options.useDownloadTranslationLayer) {
                yield* this._streamObjects()
                return
            }

            let lastSeen = 0
            for await (const {} of this._streamObjects()) {
                while (true) {
                    const {
                        batch,
                        lastSeen: newLastSeen,
                        maybeHasMore,
                    } = await downloadClientUpdates({
                        storageManager: this.options.storageManager,
                        clientSchemaVersion: this.options.clientSchemaVersion,
                        clientDeviceType: this.options.clientDeviceType,
                        captureException: this.options.captureException,
                        getNow: this.options.getNow,
                        userId: await this.options.getUserId(),
                        startTime: lastSeen,
                        deviceId: await this.options.getDeviceId(),
                        disableFailsafes: this.options.disableFailsafes,
                        filterByCollectionNames: collectionNames,
                        getConfig: this.options.getConfig,
                        fetch: this.options.fetch,
                    })
                    lastSeen = newLastSeen
                    yield { batch, lastSeen }
                    if (!maybeHasMore) {
                        break
                    }
                }

                const streamIteration = this._streamIteration
                this._streamIteration = createResolvable()
                streamIteration.resolve()
            }
        }

    async *streamUpdates(): AsyncIterableIterator<DownloadClientUpdates> {
        const userId = await this.options.getUserId()
        if (!userId) {
            throw new Error(`User tried to push update without being logged in`)
        }

        if (!this.options.useDownloadTranslationLayer) {
            yield* this._streamObjects()
            return
        }

        let lastSeen = 0
        for await (const {} of this._streamObjects()) {
            while (true) {
                const {
                    batch,
                    lastSeen: newLastSeen,
                    maybeHasMore,
                } = await downloadClientUpdates({
                    storageManager: this.options.storageManager,
                    clientSchemaVersion: this.options.clientSchemaVersion,
                    clientDeviceType: this.options.clientDeviceType,
                    captureException: this.options.captureException,
                    getNow: this.options.getNow,
                    userId: await this.options.getUserId(),
                    startTime: lastSeen,
                    deviceId: await this.options.getDeviceId(),
                    disableFailsafes: this.options.disableFailsafes,
                    getConfig: this.options.getConfig,
                    fetch: this.options.fetch,
                })
                lastSeen = newLastSeen
                yield { batch, lastSeen }
                if (!maybeHasMore) {
                    break
                }
            }

            const streamIteration = this._streamIteration
            this._streamIteration = createResolvable()
            streamIteration.resolve()
        }
    }

    async forceUpdateCheck() {
        const streamIteration = this._streamIteration
        this._forceUpdateCheck.resolve()
        await streamIteration
    }

    async *_streamObjects(): AsyncIterableIterator<DownloadClientUpdates> {
        const iterator = this.options.view.streamObjects()
        while (true) {
            const batch = await Promise.race<PersonalCloudUpdateBatch>([
                iterator.next().then((result) => result.value),
                this._forceUpdateCheck.then(() => []),
            ])
            this._forceUpdateCheck = createResolvable()
            if (batch) {
                yield { batch, lastSeen: -1 }
            }
        }
    }
}

export class StorexPersonalCloudMediaBackend implements PersonalCloudMediaBackend {
    constructor(
        public options: {
            view: PersonalCloudView
            storageManager: StorageManager
            getUserId: () => Promise<number | string | null>
            getNow(): number
        },
    ) {}

    async uploadToMedia(params: UploadToMediaParams): Promise<void> {
        const userId = await this.options.getUserId()
        if (!userId) {
            throw new Error(
                `User tried to upload to storage without being logged in`,
            )
        }

        const { storedObjects } = this.options.view.hub
        const existingIndex = storedObjects.findIndex(
            (entry) => entry.path === params.mediaPath,
        )
        if (existingIndex >= 0) {
            storedObjects[existingIndex].object = params.mediaObject
        } else {
            storedObjects.push({
                path: params.mediaPath,
                contentType: params.contentType,
                object: params.mediaObject,
            })
        }

        await writeMediaChange({
            ...params,
            storageManager: this.options.storageManager,
            userId,
            getNow: this.options.getNow,
        })
        await this.options.view.pushUpdates([
            {
                type: PersonalCloudUpdateType.Overwrite,
                collection: ':storage',
                object: {
                    nope: 'this is a media change, use the download translation layer',
                },
            },
        ])
    }

    async downloadFromMedia(params: { path: string }): Promise<Blob | null> {
        const storedObject = this.options.view.hub.storedObjects.find(
            (entry) => entry.path === params.path,
        )
        if (!storedObject) {
            return null
        }
        return storedObject.object instanceof Blob
            ? storedObject.object
            : new Blob([storedObject.object], {
                  type: storedObject.contentType,
              })
    }
}

export class PersonalCloudView {
    nextObjects = createResolvable<PersonalCloudUpdateBatch>()

    constructor(
        public hub: PersonalCloudHub,
        public id: number,
    ) {}

    async pushUpdates(updates: PersonalCloudUpdateBatch) {
        this.hub.pushUpdates(this.id, updates)
        return { clientInstructions: [] }
    }

    async *streamObjects(): AsyncIterableIterator<PersonalCloudUpdateBatch> {
        while (true) {
            const nextObjects = await this.nextObjects
            yield nextObjects
        }
    }

    receiveUpdates(updates: PersonalCloudUpdateBatch) {
        const oldNextObjects = this.nextObjects
        this.nextObjects = createResolvable()
        oldNextObjects.resolve(updates)
    }
}

export class PersonalCloudHub {
    storedObjects: Array<{
        path: string
        contentType: string
        object: UploadToMediaParams['mediaObject']
    }> = []
    _generatedIds = 0
    _views: PersonalCloudView[] = []

    getView(): PersonalCloudView {
        const source = new PersonalCloudView(this, ++this._generatedIds)
        this._views.push(source)
        return source
    }

    pushUpdates(sourceId: number, updates: PersonalCloudUpdateBatch) {
        for (const view of this._views) {
            if (view.id !== sourceId) {
                view.receiveUpdates(updates)
            }
        }
    }
}
