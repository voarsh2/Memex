import type Dexie from 'dexie'
import type StorageManager from '@worldbrain/storex/ts'
import { getObjectByPk, getObjectWhereByPk } from '@worldbrain/storex/ts/utils'
import type { StorageOperationEvent } from '@worldbrain/storex-middleware-change-watcher/ts/types'
import {
    getCurrentSchemaVersion,
    isTermsField,
} from '@worldbrain/memex-common/ts/storage/utils'
import { AsyncMutex } from '@worldbrain/memex-common/ts/utils/async-mutex'
import ActionQueue from '@worldbrain/memex-common/ts/action-queue'
import {
    PersonalCloudBackend,
    PersonalCloudUpdateType,
    PersonalCloudUpdateBatch,
    PersonalCloudClientInstructionType,
    PersonalCloudClientStorageType,
    PersonalCloudUpdate,
    PersonalCloudOverwriteUpdate,
    PersonalCloudDeviceId,
    PersonalCloudMediaBackend,
    PersonalCloudListTreeMoveUpdate,
    PersonalCloudUpdatePush,
    PersonalCloudListTreeDeleteUpdate,
} from '@worldbrain/memex-common/ts/personal-cloud/backend/types'
import { COLLECTION_NAMES as LIST_COLL_NAMES } from '@worldbrain/memex-common/ts/storage/modules/lists/constants'
import {
    CONSUMPTION_PROGRESS_COLLECTION,
    READING_CONSUMPTION_PROGRESS_COLLECTION,
    CONSUMPTION_SESSION_COLLECTION,
} from '@worldbrain/memex-common/ts/consumption-progress/constants'
import { preprocessPulledObject } from '@worldbrain/memex-common/ts/personal-cloud/utils'
import {
    PersonalCloudAction,
    PersonalCloudActionType,
    LocalPersonalCloudSettings,
    PersonalCloudRemoteInterface,
    PersonalCloudStats,
    RecordsOnlyBackend,
} from './types'
import {
    PERSONAL_CLOUD_ACTION_RETRY_INTERVAL,
    PASSIVE_DATA_CUTOFF_DATE,
} from './constants'
import type {
    ActionExecutor,
    ActionPreprocessor,
} from '@worldbrain/memex-common/ts/action-queue/types'
import { STORAGE_VERSIONS } from 'src/storage/constants'
import { wipePassiveData } from 'src/personal-cloud/storage/passive-data-wipe'
import type { SettingStore } from 'src/util/settings'
import { blobToString } from 'src/util/blob-utils'
import * as Raven from 'src/util/raven'
import type { RemoteEventEmitter } from '../../util/webextensionRPC'
import type { LocalExtensionSettings } from 'src/background-script/types'
import type { SyncSettingsStore } from 'src/sync-settings/util'
import { CLOUD_SYNC_RETRY_UL_ALARM_NAME } from './constants'
import { primaryKey } from '@worldbrain/memex-common/ts/sync-server/records'
import { queueExistingData } from '../storage/migration-preparation'
import type { AuthChange } from '@worldbrain/memex-common/ts/authentication/types'
import { LIST_TREE_OPERATION_ALIASES } from '@worldbrain/memex-common/ts/content-sharing/storage/list-tree-middleware'
import { keepWorkerAlive } from 'src/util/service-worker-utils'
import { COLLECTION_NAMES as PAGE_COLLS } from '@worldbrain/memex-common/ts/storage/modules/pages/constants'

export interface PersonalCloudBackgroundOptions {
    backend: PersonalCloudBackend
    mediaBackend: PersonalCloudMediaBackend
    webExtAPIs: { alarms: typeof chrome.alarms; runtime: typeof chrome.runtime }
    storageManager: StorageManager
    syncSettingsStore: SyncSettingsStore<'dashboard'>
    persistentStorageManager: StorageManager
    onPageDeleted?: (normalizedUrl: string) => Promise<void>
    remoteEventEmitter: RemoteEventEmitter<'personalCloud'>
    getUserId(): Promise<string | number | null>
    authChanges(): AsyncIterableIterator<AuthChange>
    settingStore: SettingStore<LocalPersonalCloudSettings>
    localExtSettingStore: SettingStore<LocalExtensionSettings>
    writeIncomingData(params: {
        storageType: PersonalCloudClientStorageType
        collection: string
        where?: { [key: string]: any }
        updates: { [key: string]: any }
    }): Promise<void>
    /** Reading or watching progress which sync brought in */
    onProgressReceived(resourceKeys: string[]): Promise<void>
    serverStorageManager: StorageManager
}

/** Which field of a collection holds the ID of its space, if not `listId` */
const LIST_ID_FIELDS: { [collection: string]: string } = {
    customLists: 'id',
    sharedListMetadata: 'localId',
}

export class PersonalCloudBackground {
    currentSchemaVersion?: Date
    actionQueue: ActionQueue<PersonalCloudAction>
    pendingActionsExecuting: Promise<void>
    firstUpload?: Promise<void>
    authChangesObserved: Promise<void>
    changesIntegrating: Promise<void>
    pushMutex = new AsyncMutex()
    pullMutex = new AsyncMutex()
    deviceId: PersonalCloudDeviceId | null = null
    reportExecutingAction?: (action: PersonalCloudAction) => void
    remoteFunctions: PersonalCloudRemoteInterface
    emitEvents = true
    debug = process.env.NODE_ENV === 'development'

    strictErrorReporting = false
    _integrationError?: Error

    stats: PersonalCloudStats = {
        pendingDownloads: 0,
        pendingUploads: 0,
    }

    constructor(public options: PersonalCloudBackgroundOptions) {
        this.actionQueue = new ActionQueue({
            storageManager: options.storageManager,
            collectionName: 'personalCloudAction',
            versions: { initial: STORAGE_VERSIONS[25].version },
            retryIntervalInMs: PERSONAL_CLOUD_ACTION_RETRY_INTERVAL,
            executeAction: (args) =>
                keepWorkerAlive(this.processPersonalCloudAction(args), {
                    runtimeAPI: options.webExtAPIs.runtime,
                }),
            preprocessAction: this.preprocessAction,
            onSetupError: (err) => Raven.captureException(err),
            setTimeout: (job, timeout) => {
                options.webExtAPIs.alarms.create(
                    CLOUD_SYNC_RETRY_UL_ALARM_NAME,
                    {
                        when: Date.now() + timeout,
                    },
                )
                return -1
            },
        })

        this.setupEventListeners()

        this.remoteFunctions = {
            runDataMigration: this.waitForSync.bind(this),
            isCloudSyncEnabled: this.isCloudSyncEnabled.bind(this),
            invokeSyncDownload: this.invokeSyncDownload.bind(this),
            countPendingSyncDownloads:
                this.countPendingSyncDownloads.bind(this),
            enableCloudSyncForNewInstall:
                this.enableSyncForNewInstall.bind(this),
            isPassiveDataRemovalNeeded:
                this.isPassiveDataRemovalNeeded.bind(this),
            runPassiveDataClean: () =>
                wipePassiveData({ db: this.dexie, visitLimit: 20 }),
        }
    }

    private get dexie(): Dexie {
        return this.options.storageManager.backend['dexie']
    }

    private setupEventListeners() {
        this.actionQueue.events.on('statsChanged', async (stats) => {
            this._modifyStats({
                pendingUploads: stats.pendingActionCount,
            })
            await this.options.settingStore.set('lastSyncUpload', Date.now())
        })
        this.options.backend.events.on('incomingChangesPending', () => {
            // Asked rather than added up, so it can't drift or count twice
            this.countPendingSyncDownloads().catch(console.error)
        })
        this.options.backend.events.on('incomingChangesProcessed', (event) => {
            const pendingDownloads = this.stats.pendingDownloads - event.count
            this._modifyStats({
                pendingDownloads: pendingDownloads < 0 ? 0 : pendingDownloads,
            })
        })
    }

    private isCloudSyncEnabled = () => this.options.settingStore.get('isSetUp')

    countPendingSyncDownloads: PersonalCloudRemoteInterface['countPendingSyncDownloads'] =
        async () => {
            const pendingDownloads =
                await this.options.backend.countPendingUpdates({})

            this._modifyStats({ pendingDownloads: pendingDownloads ?? 0 })
            return pendingDownloads
        }

    invokeSyncDownload = async () => {
        this.options.backend.triggerSyncContinuation()
        // The sync menu blanks its counts when asking, and would otherwise
        // spin until something happened to change them
        this._modifyStats({})
    }

    async setup() {
        this.deviceId = await this.options.settingStore.get('deviceId')

        this.currentSchemaVersion = getCurrentSchemaVersion(
            this.options.storageManager,
        )

        await this.actionQueue.setup({ paused: true })
        this._modifyStats({
            pendingUploads: this.actionQueue.pendingActionCount ?? 0,
        })

        await this.startSync()
    }

    private async observeAuthChanges() {
        for await (const { nextUser, deviceId } of this.options.authChanges()) {
            this.deviceId = deviceId

            if (nextUser != null) {
                this.actionQueue.unpause()
                await this.startSync()
            } else {
                this.actionQueue.pause()
                this._modifyStats({
                    pendingDownloads: 0,
                    pendingUploads: 0,
                })
            }
        }
    }

    async enableSync() {
        await this.options.settingStore.set('isSetUp', true)
    }

    enableSyncForNewInstall = async (now = Date.now()) => {
        await this.enableSync()
        await this.startSync()
    }

    async startSync() {
        const userId = await this.options.getUserId()
        if (userId != null) {
            this.actionQueue.unpause()
        } else {
            this.actionQueue.pause()
        }

        if (!this.pendingActionsExecuting) {
            this.pendingActionsExecuting =
                this.actionQueue.executePendingActions()
        }
        // These will never return, so don't await for it
        if (!this.authChangesObserved) {
            this.authChangesObserved = this.observeAuthChanges()
        }
        if (!this.changesIntegrating) {
            this.changesIntegrating = this.integrateContinuously()
        }
        // Not awaited, as it talks to the server
        if (userId != null) {
            this.firstUpload ??= this.uploadExistingIfNeeded().finally(
                () => (this.firstUpload = undefined),
            )
        }
    }

    /**
     * A user's own server starts empty, or may have been reset: it is then sent
     * everything. Runs again at the next start if interrupted.
     */
    private async uploadExistingIfNeeded() {
        const backend = this.recordsOnlyBackend
        try {
            if (await backend?.needsFirstUpload()) {
                await this.uploadExistingData()
                await backend.markFirstUploadQueued()
            }
        } catch (err) {
            console.error('Could not queue the first upload', err)
        }
    }

    private _modifyStats(updates: Partial<PersonalCloudStats>) {
        this.stats = { ...this.stats, ...updates }
        this._debugLog('Updated stats', this.stats)
        if (this.emitEvents) {
            try {
                this.options.remoteEventEmitter.emit('cloudStatsUpdated', {
                    stats: this.stats,
                })
            } catch (err) {
                console.error('Error while emitting updated stats:', err)
            }
        }
    }

    async integrateAllUpdates(): Promise<void> {
        const { backend, settingStore } = this.options
        const { batch, lastSeen } = await backend.bulkDownloadUpdates()
        await this.integrateUpdates(batch)
        await settingStore.set('lastSeen', lastSeen)
    }

    async integrateContinuously() {
        const { backend, settingStore } = this.options
        try {
            for await (const { batch, lastSeen } of backend.streamUpdates({
                mode: 'continuous-invocation',
                skipInvocationOnUserChange: true,
            })) {
                try {
                    await keepWorkerAlive(
                        (async () => {
                            await this.integrateUpdates(batch)
                            await settingStore.set('lastSeen', lastSeen)
                        })(),
                        { runtimeAPI: this.options.webExtAPIs.runtime },
                    )
                } catch (err) {
                    if (this.strictErrorReporting) {
                        this._integrationError = err
                        throw err
                    } else {
                        console.error(
                            `Error integrating update from cloud`,
                            err,
                        )
                        Raven.captureException(err)
                    }
                }
            }
        } catch (err) {
            this._integrationError = err
            if (!this.strictErrorReporting) {
                console.error(err)
            }
        }
    }

    async __integrateContinuouslyForCollectionFromTime(
        collectionNames: string[],
        startTime: number,
    ) {
        const { backend, settingStore } = this.options
        try {
            for await (const {
                batch,
                lastSeen,
            } of backend.streamCollectionData({ collectionNames, startTime })) {
                try {
                    await this.integrateUpdates(batch)
                    await settingStore.set('lastSeen', lastSeen)
                } catch (err) {
                    if (this.strictErrorReporting) {
                        this._integrationError = err
                        throw err
                    } else {
                        console.error(
                            `Error integrating update from cloud`,
                            err,
                        )
                        Raven.captureException(err)
                    }
                }
            }
        } catch (err) {
            this._integrationError = err
            if (!this.strictErrorReporting) {
                console.error(err)
            }
        }
    }

    async sendCountPendingDownloadsDownUpdate() {
        if (this.emitEvents) {
            try {
                await this.options.remoteEventEmitter.emit(
                    'cloudStatsUpdated',
                    {
                        stats: {
                            pendingDownloads: this.stats.pendingDownloads - 1,
                            pendingUploads: this.stats.pendingUploads,
                        },
                    },
                )
            } catch (err) {
                console.error('Error while emitting updated stats:', err)
            }
        }
    }

    async integrateUpdates(updates: PersonalCloudUpdateBatch) {
        this.options.remoteEventEmitter.emit('downloadStarted')
        const { releaseMutex } = await this.pullMutex.lock()
        try {
            for (const update of updates) {
                try {
                    await this.integrateUpdate(update)
                } catch (err) {
                    // It is not asked for again, so say which change it was
                    console.error(
                        'Could not apply a change from the server:',
                        update.type,
                        'collection' in update ? update.collection : '',
                        'where' in update ? JSON.stringify(update.where) : '',
                    )
                    throw err
                }
            }
        } finally {
            releaseMutex()
        }
        const progressKeys = updates.flatMap((update) =>
            'collection' in update &&
            (update.collection === CONSUMPTION_PROGRESS_COLLECTION ||
                update.collection === READING_CONSUMPTION_PROGRESS_COLLECTION ||
                // A new history row; a removed one comes with its snapshot
                (update.collection === CONSUMPTION_SESSION_COLLECTION &&
                    'object' in update))
                ? // A put names it in the row, a delete in what it matches
                  [
                      (('object' in update && update.object.resourceKey) ||
                          ('where' in update &&
                              update.where.resourceKey)) as string,
                  ]
                : [],
        )
        if (progressKeys.length) {
            await this.options.onProgressReceived(progressKeys)
        }
        this.options.remoteEventEmitter.emit('downloadStopped')
    }

    async integrateUpdate(update: PersonalCloudUpdate) {
        this._debugLog('Processing update', update)

        const storageManager =
            (update.type === PersonalCloudUpdateType.Delete ||
                update.type === PersonalCloudUpdateType.Overwrite) &&
            update.storage === 'persistent'
                ? this.options.persistentStorageManager
                : this.options.storageManager

        const doesListExist = async (id: number): Promise<boolean> => {
            const existing = await storageManager
                .collection('customLists')
                .findOneObject({ id })
            return !!existing
        }

        if (update.type === PersonalCloudUpdateType.Overwrite) {
            preprocessPulledObject({
                storageRegistry: storageManager.registry,
                collection: update.collection,
                object: update.object,
            })
            if (update.media) {
                try {
                    await this.downloadMedia(update)
                } catch (err) {
                    const errorMsg = `Error while downloading media for update`
                    console.error(`${errorMsg}:`, err)
                    Raven.captureBreadcrumb({ update })
                    Raven.captureException(new Error(err))
                }
            }

            await this.options.writeIncomingData({
                storageType:
                    update.storage ?? PersonalCloudClientStorageType.Normal,
                collection: update.collection,
                updates: update.object,
                where: update.where,
            })
        } else if (update.type === PersonalCloudUpdateType.Delete) {
            await storageManager.backend.operation(
                'deleteObjects',
                update.collection,
                update.where,
            )
            // Deleted on another device. Interrupted, the change is applied
            // again, as it is only then noted as pulled
            if (update.collection === 'pages' && update.where.url) {
                await this.options.onPageDeleted?.(update.where.url as string)
            }
        } else if (update.type === PersonalCloudUpdateType.ListTreeMove) {
            // Skip op if lists don't exist (most likely been deleted)
            if (
                !(await doesListExist(update.rootNodeLocalListId)) ||
                !(update.parentLocalListId != null
                    ? await doesListExist(update.parentLocalListId)
                    : true)
            ) {
                this.sendCountPendingDownloadsDownUpdate()
                return
            }
            await storageManager.operation(
                LIST_TREE_OPERATION_ALIASES.moveTree,
                LIST_COLL_NAMES.listTrees,
                {
                    localListId: update.rootNodeLocalListId,
                    newParentListId: update.parentLocalListId,
                },
                { skipSync: true },
            )
        } else if (update.type === PersonalCloudUpdateType.ListTreeDelete) {
            // Skip op if lists don't exist (most likely been deleted)
            if (!(await doesListExist(update.rootNodeLocalListId))) {
                this.sendCountPendingDownloadsDownUpdate()
                return
            }
            await storageManager.operation(
                LIST_TREE_OPERATION_ALIASES.deleteTree,
                LIST_COLL_NAMES.listTrees,
                {
                    localListId: update.rootNodeLocalListId,
                },
                { skipSync: true },
            )
        }
        this.sendCountPendingDownloadsDownUpdate()
    }

    async downloadMedia(
        update: Pick<PersonalCloudOverwriteUpdate, 'media' | 'object'>,
    ) {
        await Promise.all(
            Object.entries(update.media).map(
                async ([fieldName, { path, type }]) => {
                    let fieldValue: Blob | string =
                        await this.options.mediaBackend.downloadFromMedia({
                            path,
                        })
                    if (type === 'text' || type === 'json') {
                        if (fieldValue instanceof Blob) {
                            fieldValue = await blobToString(fieldValue)
                        }
                    }
                    if (type === 'json') {
                        fieldValue = JSON.parse(fieldValue as string)
                    }

                    update.object[fieldName] = fieldValue
                },
            ),
        )
    }

    waitForSync = async () => {
        this._debugLog('waitForSync start')
        await this.pushMutex.wait()
        this._debugLog('pushMutex done')
        await this.pullMutex.wait()
        this._debugLog('pullMutex done')
        await this.actionQueue.waitForSync()
        this._debugLog('actionQueue done')
        if (this.strictErrorReporting && this._integrationError) {
            throw this._integrationError
        }
        this._debugLog('waitForSync done')
    }

    private get recordsOnlyBackend(): RecordsOnlyBackend | null {
        const backend = this.options.backend as Partial<RecordsOnlyBackend>
        return backend.storesRecordsOnly
            ? (backend as RecordsOnlyBackend)
            : null
    }

    /**
     * Space tree moves and deletions write past the storage middleware and are
     * sent as tree operations. A backend which only stores records asks for the
     * changed records too, found by comparing them before and after.
     */
    async captureListTreeWrite(params: {
        listIds: number[]
        collections: string[]
        write: () => Promise<void>
    }) {
        if (this.deviceId == null || !this.recordsOnlyBackend) {
            return params.write()
        }
        const { storageManager } = this.options
        const find = async () => {
            const found = new Map<string, { collection: string; where: any }>()
            for (const collection of params.collections) {
                const field = LIST_ID_FIELDS[collection] ?? 'listId'
                const { fields } = primaryKey(
                    storageManager.registry,
                    collection,
                )
                const objects = await storageManager
                    .collection(collection)
                    .findObjects<any>({ [field]: { $in: params.listIds } })
                for (const object of objects) {
                    const where = Object.fromEntries(
                        fields.map((pk) => [pk, object[pk]]),
                    )
                    found.set(collection + JSON.stringify(where), {
                        collection,
                        where,
                    })
                }
            }
            return found
        }

        const before = await find()
        await params.write()
        const after = await find()

        const updates: PersonalCloudUpdatePush[] = []
        for (const [id, { collection, where }] of before) {
            if (!after.has(id)) {
                updates.push(this.deleteOf(collection, where))
            }
        }
        for (const { collection, where } of after.values()) {
            const object = await storageManager
                .collection(collection)
                .findOneObject<any>(where)
            updates.push(this.overwriteOf(collection, object))
        }
        await this.queuePush(updates)
    }

    private async queuePush(updates: PersonalCloudUpdatePush[]) {
        await this.actionQueue.scheduleAction(
            { type: PersonalCloudActionType.PushObject, updates },
            { queueInteraction: 'queue-and-return' },
        )
    }

    private deleteOf(collection: string, where: any): PersonalCloudUpdatePush {
        return {
            type: PersonalCloudUpdateType.Delete,
            schemaVersion: this.currentSchemaVersion!,
            deviceId: this.deviceId,
            collection,
            where,
        }
    }

    /** `object` must be read fresh, as search terms and files are stripped */
    private overwriteOf(
        collection: string,
        object: any,
    ): PersonalCloudUpdatePush {
        return {
            type: PersonalCloudUpdateType.Overwrite,
            schemaVersion: this.currentSchemaVersion!,
            deviceId: this.deviceId,
            collection,
            object: this.preprocessObjectForPush({ collection, object }),
        }
    }

    async handleListTreeStorageChange(
        update:
            | PersonalCloudListTreeMoveUpdate
            | PersonalCloudListTreeDeleteUpdate,
    ) {
        await this.actionQueue.scheduleAction(
            {
                type: PersonalCloudActionType.PushObject,
                updates: [
                    {
                        ...update,
                        deviceId: this.deviceId,
                        schemaVersion: this.currentSchemaVersion!,
                    },
                ],
            },
            { queueInteraction: 'queue-and-return' },
        )
    }

    async handlePostStorageChange(event: StorageOperationEvent<'post'>) {
        this._debugLog('Process storage change:', event)

        const { releaseMutex } = await this.pushMutex.lock()

        for (const change of event.info.changes) {
            const { collection } = change
            if (change.type === 'create') {
                const object = await getObjectByPk(
                    this.options.storageManager,
                    collection,
                    change.pk,
                )
                if (!object) {
                    // Here we assume the object is already deleted again before
                    // we got the change to look at it, so just ignore the create
                    continue
                }
                await this.queuePush([this.overwriteOf(collection, object)])
            } else if (change.type === 'modify') {
                const objects = await Promise.all(
                    change.pks.map((pk) =>
                        getObjectByPk(
                            this.options.storageManager,
                            collection,
                            pk,
                        ),
                    ),
                )
                await this.queuePush(
                    objects
                        .filter((object) => !!object)
                        .map((object) => ({
                            type: PersonalCloudUpdateType.Overwrite,
                            schemaVersion: this.currentSchemaVersion!,
                            deviceId: this.deviceId,
                            collection,
                            object,
                        })),
                )
            } else if (change.type === 'delete') {
                const wheres = await Promise.all(
                    change.pks.map((pk) =>
                        getObjectWhereByPk(
                            this.options.storageManager.registry,
                            collection,
                            pk,
                        ),
                    ),
                )
                await this.queuePush(
                    wheres.map((where) => this.deleteOf(collection, where)),
                )
            }
        }

        releaseMutex()
    }

    /** Queues every existing record, for an account which has none of them */
    async uploadExistingData() {
        await queueExistingData({
            db: this.dexie,
            chunkSize: 100,
            // Queued deletions must still be sent
            resetQueue: async () => {},
            queueObjs: ({ collection, objs }) =>
                this.queuePush(
                    objs.map((object) => this.overwriteOf(collection, object)),
                ),
        })()
    }

    preprocessObjectForPush({
        collection,
        object,
    }: {
        collection: string
        object: any
    }) {
        for (const field of Object.keys(object)) {
            if (isTermsField({ collection, field })) {
                delete object[field]
            }
        }
        if (collection === 'pages') {
            delete object.text
        }
        if (collection === 'favIcons') {
            delete object.favIcon
        }
        return object
    }

    processPersonalCloudAction: ActionExecutor<PersonalCloudAction> = async ({
        action,
    }) => {
        if (this.deviceId == null || (await this.options.getUserId()) == null) {
            this._debugLog(
                'Tried to execute action without deviceId, so pausing the action queue',
            )
            return { pauseAndRetry: true }
        }
        this._debugLog('Executing action', action)

        // For automated tests
        this.reportExecutingAction?.(action)

        if (
            action.type === PersonalCloudActionType.PushObject &&
            action.updates.length > 0
        ) {
            const { clientInstructions } =
                await this.options.backend.pushUpdates(
                    action.updates.map((update) => {
                        // This covers a bug where we'd store NaN in one of the pageMetadata coll values, which would cause a JSON serialization error on sending to FB
                        if (
                            update.type === PersonalCloudUpdateType.Overwrite &&
                            update.collection === PAGE_COLLS.pageMetadata &&
                            isNaN(update.object['releaseDate'])
                        ) {
                            update.object['releaseDate'] = undefined
                        }
                        return {
                            ...update,
                            deviceId: update.deviceId ?? this.deviceId,
                        }
                    }),
                )
            if (clientInstructions.length) {
                await this.actionQueue.scheduleAction(
                    {
                        type: PersonalCloudActionType.ExecuteClientInstructions,
                        clientInstructions,
                    },
                    { queueInteraction: 'skip-queue' },
                )
            }
        } else if (
            action.type === PersonalCloudActionType.ExecuteClientInstructions
        ) {
            const { clientInstructions } = action
            await Promise.all(
                clientInstructions.map(async (instruction) => {
                    if (
                        instruction.type ===
                        PersonalCloudClientInstructionType.UploadToStorage
                    ) {
                        const storageManager =
                            instruction.storage === 'persistent'
                                ? this.options.persistentStorageManager
                                : this.options.storageManager

                        if (
                            !storageManager.registry.collections[
                                instruction.collection
                            ]
                        ) {
                            const errorMsg = `Non-existing collection in clientInstruction:`
                            console.error(errorMsg, instruction)
                            Raven.captureBreadcrumb({
                                clientInstruction: instruction,
                            })
                            Raven.captureException(new Error(errorMsg))
                            return
                        }

                        let dbObject
                        try {
                            dbObject = await storageManager
                                .collection(instruction.collection)
                                .findObject(instruction.uploadWhere)
                        } catch (err) {
                            console.error(
                                `Could not fetch dbObject for instruction`,
                                instruction,
                                err,
                            )
                            Raven.captureBreadcrumb({
                                clientInstruction: instruction,
                            })
                            Raven.captureException(err)
                            return
                        }
                        if (!dbObject) {
                            this._debugLog(
                                'Could not find dbObject for clientInstruction:',
                                instruction,
                            )
                            return
                        }
                        let storageObject = dbObject[instruction.uploadField]
                        if (instruction.uploadAsJson) {
                            storageObject = new Blob(
                                [JSON.stringify(storageObject)],
                                {
                                    type:
                                        instruction.uploadContentType ??
                                        'application/json',
                                },
                            )
                        }
                        if (
                            !storageObject ||
                            (typeof storageObject !== 'string' &&
                                !(storageObject instanceof Blob))
                        ) {
                            const errorMsg = `Don't know how to store object for instruction`
                            console.error(errorMsg, instruction)
                            Raven.captureBreadcrumb({
                                clientInstruction: instruction,
                            })
                            Raven.captureException(new Error(errorMsg))
                            return
                        }
                        try {
                            await this.options.mediaBackend.uploadToMedia({
                                deviceId: this.deviceId,
                                mediaPath: instruction.uploadPath,
                                mediaObject: storageObject,
                                changeInfo: instruction.changeInfo,
                                contentType: instruction.uploadContentType,
                            })
                        } catch (e) {
                            console.error(
                                'Could not execute client instruction',
                                instruction,
                            )
                            console.error(e)
                            Raven.captureBreadcrumb({
                                clientInstruction: instruction,
                            })
                            Raven.captureException(e)
                        }
                    }
                }),
            )
        }
    }

    preprocessAction: ActionPreprocessor<PersonalCloudAction> = (action) => {
        this._debugLog('Scheduling action:', action)
        return { valid: true }
    }

    async getBlockStats(): Promise<{ usedBlocks: number }> {
        const userId = await this.options.getUserId()
        if (!userId) {
            throw new Error(`Cannot get block stats if not authenticated`)
        }

        const serverStorageManager = this.options.serverStorageManager
        const blockStats = await serverStorageManager.operation(
            'findObject',
            'personalBlockStats',
            {
                user: userId,
            },
        )
        if (!blockStats) {
            return { usedBlocks: 0 }
        }
        return blockStats.usedBlocks
    }

    _debugLog(...args: any[]) {
        if (this.debug) {
            console['log']('Personal Cloud -', ...args)
        }
    }

    private isPassiveDataRemovalNeeded: () => Promise<boolean> = async () => {
        const { localExtSettingStore } = this.options

        const installTime = await localExtSettingStore.get('installTimestamp')
        return installTime < PASSIVE_DATA_CUTOFF_DATE.getTime()
    }
}
