import type TypedEventEmitter from 'typed-emitter'
import type StorageManager from '@worldbrain/storex/ts'
import type {
    FunctionsBackendStorage,
    FunctionsBackendServices,
    FunctionsConfigGetter,
    ExceptionCapturer,
} from '../../firebase-backend/types'
import type { UserReference } from '../../web-interface/types/users'
import type { PersonalDeviceType } from '../storage/types'
import type { AutoPk } from '../../storage/types'
import type fetch from 'node-fetch'

export interface PersonalCloudBackend {
    events: TypedEventEmitter<PersonalCloudBackendEvents>

    countPendingUpdates(params: {
        collectionNames?: string[]
        startTime?: number
    }): Promise<number>
    /** @deprecated Use `countPendingUpdates` instead, which uses the newer Firestore aggregation API. */
    countChanges(
        params: CountChangesParams,
    ): AsyncIterableIterator<CountChangesStatus>
    pushUpdates(
        updates: PersonalCloudUpdatePushBatch,
    ): Promise<UploadClientUpdatesResult>
    streamCollectionData(opts: {
        collectionNames: string[]
        startTime?: number
    }): AsyncIterableIterator<DownloadClientUpdates>
    streamUpdates(
        opts: StreamUpdatesOpts,
    ): AsyncIterableIterator<DownloadClientUpdates>
    triggerSyncContinuation(): void
    bulkDownloadUpdates(): Promise<DownloadClientUpdates>
}

export interface StreamUpdatesOpts {
    mode: 'single-invocation' | 'continuous-invocation'
    skipInvocationOnUserChange?: boolean
    /** Only makes sense to set in 'single-invocation' mode. */
    startTime?: number
}

export interface PersonalCloudMediaBackend {
    uploadToMedia(params: UploadToMediaParams): Promise<void>
    downloadFromMedia(params: { path: string }): Promise<Blob | null>
}

export interface CountChangesParams {
    userReference: UserReference
}
export interface CountChangesStatus {
    totalCount: number
    final: boolean
}
export interface PersonalCloudBackendEvents {
    // These are changes processed while streaming or manual bulk download.
    // To get numbers for a status indicator, you need to first countChanges(),
    // save that number, start streaming and keep subtracting processed changes
    // and adding pending changes.
    incomingChangesProcessed(event: { count: number }): void

    // These are the changes detected by listing to the database while
    // streaming changes, not the ones counted by the countChanges() method
    incomingChangesPending(event: { changeCountDelta: number }): void

    // A file of a saved page which the server no longer has
    fileUnavailable(event: { key: [string, string]; error: string }): void
}

export interface UploadToMediaParams {
    deviceId: number | string
    mediaPath: string
    mediaObject: string | Blob | Buffer
    contentType: string
    changeInfo: MediaChangeInfo
    userId?: AutoPk
}

export interface UploadClientUpdatesResult {
    clientInstructions: PersonalCloudClientInstruction[]
}

export type DownloadClientUpdates = Pick<
    DownloadClientUpdatesReturnType,
    'batch' | 'lastSeen'
>

export interface DownloadClientUpdatesParams {
    clientSchemaVersion: Date
    clientDeviceType: PersonalDeviceType
    startTime: number
    deviceId: PersonalCloudDeviceId
    filterByCollectionNames?: string[]
}

export interface DownloadClientUpdatesReturnType {
    batch: PersonalCloudUpdateBatch
    lastSeen: number
    maybeHasMore: boolean
    changesProcessed: number
    ownChangesProcessed: number
}

export interface PersonalCloudService {
    uploadClientUpdates(params: {
        updates: PersonalCloudUpdatePushBatch
        deviceId: PersonalCloudDeviceId
    }): Promise<UploadClientUpdatesResult>
    downloadClientUpdates(
        params: DownloadClientUpdatesParams,
    ): Promise<DownloadClientUpdatesReturnType>
    countPendingClientUpdates(
        params: DownloadClientUpdatesParams,
    ): Promise<number>
}

export type PersonalCloudUpdate =
    | PersonalCloudDeleteUpdate
    | PersonalCloudOverwriteUpdate
    | PersonalCloudListTreeMoveUpdate
    | PersonalCloudListTreeDeleteUpdate

export enum PersonalCloudUpdateType {
    Delete = 'delete',
    Overwrite = 'overwrite',
    ListTreeMove = 'listTreeMove',
    ListTreeDelete = 'listTreeDelete',
}

export interface PersonalCloudOverwriteUpdate {
    /** Means that it should be created if not exists and all fields of existing objects replaced if it exists */
    type: PersonalCloudUpdateType.Overwrite
    collection: string
    object: any
    storage?: PersonalCloudClientStorageType
    where?: { [key: string]: any }

    /** Says which paths to retrieve (values) storing them in which keys of the object (key) */
    media?: {
        [key: string]: { path: string; type: 'text' | 'json' | 'binary' }
    }
}

export interface PersonalCloudDeleteUpdate {
    type: PersonalCloudUpdateType.Delete
    collection: string
    where: { [key: string]: number | string }
    storage?: PersonalCloudClientStorageType
}

export interface PersonalCloudListTreeMoveUpdate {
    type: PersonalCloudUpdateType.ListTreeMove
    rootNodeLocalListId: number
    parentLocalListId: number | null
}

export interface PersonalCloudListTreeDeleteUpdate {
    type: PersonalCloudUpdateType.ListTreeDelete
    rootNodeLocalListId: number
}

export type PersonalCloudUpdateBatch = Array<PersonalCloudUpdate>
export type PersonalCloudUpdatePushBatch = Array<PersonalCloudUpdatePush>
export type PersonalCloudDeviceId = number | string

export type PersonalCloudUpdatePush = {
    schemaVersion: Date
    deviceId: PersonalCloudDeviceId
} & PersonalCloudUpdate

export interface TranslationLayerDependencies {
    storageManager: StorageManager
    getSqlStorageMananager?(): Promise<StorageManager>
    userId: number | string
    firebaseUserId?: number | string
    deviceId?: PersonalCloudDeviceId
    firebaseDeviceId?: PersonalCloudDeviceId
    getConfig: FunctionsConfigGetter
    captureException: ExceptionCapturer
    fetch: typeof fetch
    getNow(): number
    autoPkType?: 'string' | 'number'
    useSql?: boolean
}

export interface DownloadTranslationLayerDependencies extends TranslationLayerDependencies {
    clientSchemaVersion: Date
    clientDeviceType: PersonalDeviceType
    startTime: number
    development?: boolean
    disableFailsafes?: boolean
    filterByCollectionNames?: string[]
    /** Should only be used in a test environment. */
    __queryResultLimit?: number
}

export interface UploadTranslationLayerDependencies extends TranslationLayerDependencies {
    storageModules: Pick<
        FunctionsBackendStorage['modules'],
        'contentSharing' | 'users'
    >
    services: Pick<
        FunctionsBackendServices,
        'activityStreams' | 'pushMessaging'
    >
}

export enum PersonalCloudClientInstructionType {
    UploadToStorage = 'upload-to-storage',
}
export type PersonalCloudClientInstruction = UploadToStorageClientInstruction
export interface UploadToStorageClientInstruction {
    type: PersonalCloudClientInstructionType.UploadToStorage
    storage: PersonalCloudClientStorageType
    collection: string

    // Data about what should be uploaded from where
    uploadWhere: { [key: string]: any }
    uploadField: string
    uploadPath: string
    uploadContentType?: PersonalCloudMediaContentType
    uploadAsJson?: boolean

    // Data about what should be written to the `personalDataChange` log
    changeInfo: MediaChangeInfo
}

export enum PersonalCloudClientStorageType {
    Normal = 'normal',
    Persistent = 'persistent',
}

export enum PersonalCloudMediaContentType {
    PDF = 'application/x-memex-pdf-content',
    HTML = 'application/x-memex-html-body',
}

//  This is the `info` attached to a `personalDataChange` generated by an upload to Cloud Storage
export type MediaChangeInfo = DocContentMediaChangeInfo | FavIconMediaChangeInfo

export interface DocContentMediaChangeInfo {
    type: 'htmlBody' | 'pdfContent'
    normalizedUrl: string
}

export interface FavIconMediaChangeInfo {
    type: 'favIcon'
    hostname: string
}

export type SyncTriggerSetup = (
    lastProcessedTime: number,
    getDeviceId: () => Promise<string | number>,
    onChanges: (changeCount: number) => void,
) => { unsubscribe: () => void } | null
