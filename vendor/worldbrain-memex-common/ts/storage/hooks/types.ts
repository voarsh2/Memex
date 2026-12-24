import type fetch from 'node-fetch'
import type { firestore } from 'firebase-admin'
import type StorageManager from '@worldbrain/storex/ts'
import type { UserReference } from '../../web-interface/types/users'
import type { Services } from '../../services/types'
import type {
    ExceptionCapturer,
    FunctionsBackendServices,
    FunctionsBackendStorageModules,
    FunctionsConfigGetter,
} from '../../firebase-backend/types'
import type { PersonalCloudMediaBackend } from '../../personal-cloud/backend/types'
import type { URLNormalizer } from '../../url-utils/normalize/types'

export type StorageHookOperation = 'create' | 'delete'

export interface StorageHook {
    collection: string
    operation: StorageHookOperation
    userField?: string
    numberOfGroups: number
    function: (context: StorageHookContext) => Promise<void>
}

export type StorageHooks = { [name: string]: StorageHook }

export interface StorageHookContext {
    fetch: typeof fetch
    collection: string
    getNow: () => number
    objectId: number | string
    storageManager: StorageManager
    storageModules: Pick<FunctionsBackendStorageModules, 'users'>
    getSqlStorageMananager?: () => Promise<StorageManager>
    services: Pick<Services, 'activityStreams'>
    personalCloudMediaBackend: PersonalCloudMediaBackend
    /** NOTE: only available if hook triggered from FB function context (as opposed to Memex-Social Web UI) */
    backendServices?: Pick<FunctionsBackendServices, 'pushMessaging'>
    operation: StorageHookOperation
    userReference: UserReference | null
    captureException: ExceptionCapturer
    getObject: <T = any>() => Promise<T>
    getConfig: FunctionsConfigGetter
    normalizeUrl: URLNormalizer
}

/** Use with data taken straight from Firestore (e.g., triggers/hooks) for data types that have both `createdWhen` and `updatedWhen` timestamp fields. */
export type WithFirestoreTimestamps<T> = T & {
    updatedWhen: firestore.Timestamp
    createdWhen: firestore.Timestamp
}
