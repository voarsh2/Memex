import 'firebase/compat/database'
import 'firebase/compat/firestore'
import StorageManager, { StorageBackend } from '@worldbrain/storex/ts'
import {
    registerModuleMapCollections,
    _defaultOperationExecutor,
} from '@worldbrain/storex-pattern-modules/ts'
import { SharedSyncLogStorage } from '@worldbrain/storex-sync/ts/shared-sync-log/storex'
import UserStorage from '../user-management/storage'
import { DexieStorageBackend } from '@worldbrain/storex-backend-dexie'
import inMemory from '@worldbrain/storex-backend-dexie/ts/in-memory'
import ContentSharingStorage from '../content-sharing/storage'
import type { ServerStorage } from './types'
import ContentConversationStorage from '../content-conversations/storage'
import ActivityStreamsStorage from '../activity-streams/storage'
import ActivityFollowsStorage from '../activity-follows/storage'
import PersonalCloudStorage from '../personal-cloud/storage'
import { DiscordRetroSyncStorage } from '../discord/queue'
import DiscordStorage from '../discord/storage'
import type { StorageMiddleware } from '@worldbrain/storex/ts/types/middleware'
import SlackStorage from '../slack/storage'
import { SlackRetroSyncStorage } from '../slack/storage/retro-sync'
import { PublicApiStorage } from '../public-api/storage'
import { UploadsStorage } from '../uploads/storage'
import { BlueskyStorage } from 'ts/bsky/storage'

let shouldLogOperations = false

export async function createServerStorage(
    storageManager: StorageManager,
    options: {
        autoPkType: 'string' | 'number'
        sharedSyncLog?: SharedSyncLogStorage
        skipApplicationLayer?: boolean
        middleware?: StorageMiddleware[]
    },
): Promise<ServerStorage> {
    try {
        globalThis['setServerStorageLoggingEnabled'] = (value: boolean) =>
            (shouldLogOperations = value)
    } catch (e) {}

    const operationExecuter = (stroageModuleName: string) =>
        _defaultOperationExecutor(storageManager)
    // const operationExecuter = !options.skipApplicationLayer
    //     ? getFirebaseOperationExecuter(storageManager)
    //     : (stroageModuleName: string) =>
    //           _defaultOperationExecutor(storageManager)

    const sharedSyncLog =
        options.sharedSyncLog ??
        new SharedSyncLogStorage({
            storageManager,
            autoPkType: 'string',
        })
    const contentSharing = new ContentSharingStorage({
        storageManager,
        operationExecuter: operationExecuter('contentSharing'),
        ...options,
    })
    const contentConversations = new ContentConversationStorage({
        storageManager,
        contentSharing,
        operationExecuter: operationExecuter('contentConversations'),
        ...options,
    })
    const users = new UserStorage({
        storageManager,
        operationExecuter: operationExecuter('users'),
    })
    const activityStreams = new ActivityStreamsStorage({
        storageManager,
    })
    const personalCloud = new PersonalCloudStorage({
        storageManager,
        autoPkType: options.autoPkType,
    })
    const activityFollows = new ActivityFollowsStorage({
        storageManager,
        operationExecuter: operationExecuter('activityFollows'),
    })
    const discord = new DiscordStorage({
        storageManager,
        operationExecuter: operationExecuter('discord'),
    })
    const discordRetroSync = new DiscordRetroSyncStorage({
        storageManager,
        operationExecuter: operationExecuter('discordRetroSync'),
    })
    const slack = new SlackStorage({
        storageManager,
        operationExecuter: operationExecuter('slack'),
    })
    const slackRetroSync = new SlackRetroSyncStorage({
        storageManager,
        operationExecuter: operationExecuter('slackRetroSync'),
    })
    const bluesky = new BlueskyStorage({
        storageManager,
        operationExecuter: operationExecuter('bluesky'),
    })
    const publicApi = new PublicApiStorage({ storageManager })
    const uploads = new UploadsStorage({ storageManager })
    const serverStorage: ServerStorage = {
        manager: storageManager,
        modules: {
            sharedSyncLog,
            users,
            bluesky,
            contentSharing,
            activityStreams,
            activityFollows,
            contentConversations,
            personalCloud,
            discordRetroSync,
            discord,
            slackRetroSync,
            slack,
            publicApi,
            uploads,
        },
    }
    registerModuleMapCollections(storageManager.registry, serverStorage.modules)
    await storageManager.finishInitialization()

    return serverStorage
}

export function createMemoryServerStorage(options?: {
    setupMiddleware?(manager: StorageManager): StorageMiddleware[]
}): Promise<ServerStorage> {
    const backend = new DexieStorageBackend({
        dbName: 'server',
        idbImplementation: inMemory(),
        legacyMemexCompatibility: true,
    })
    const storageManager = createStorageManager(backend, options)

    return createServerStorage(storageManager, {
        autoPkType: 'number',
        skipApplicationLayer: true,
    })
}

export function createStorageManager(
    backend: StorageBackend,
    options?: {
        setupMiddleware?(manager: StorageManager): StorageMiddleware[]
    },
) {
    const storageManager = new StorageManager({ backend })
    const middleware = options?.setupMiddleware?.(storageManager) ?? []
    if (middleware.length) {
        storageManager.setMiddleware(middleware)
    }
    return storageManager
}
