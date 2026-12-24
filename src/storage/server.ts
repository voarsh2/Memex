import StorageManager, { StorageBackend } from '@worldbrain/storex/ts'
import {
    DexieStorageBackend,
    IndexedDbImplementation,
} from '@worldbrain/storex-backend-dexie/ts'
import {
    registerModuleMapCollections,
    _defaultOperationExecutor,
} from '@worldbrain/storex-pattern-modules/ts'
import { SharedSyncLogStorage } from '@worldbrain/storex-sync/ts/shared-sync-log/storex'
import UserStorage from '@worldbrain/memex-common/ts/user-management/storage'
import { ContentSharingStorage } from 'src/content-sharing/background/storage'
import type { ServerStorage } from './types'
import ContentConversationStorage from '@worldbrain/memex-common/ts/content-conversations/storage'
import ActivityStreamsStorage from '@worldbrain/memex-common/ts/activity-streams/storage'
import ActivityFollowsStorage from '@worldbrain/memex-common/ts/activity-follows/storage'
import PersonalCloudStorage from '@worldbrain/memex-common/ts/personal-cloud/storage'
import { DiscordRetroSyncStorage } from '@worldbrain/memex-common/ts/discord/queue'
import DiscordStorage from '@worldbrain/memex-common/ts/discord/storage'
import type { StorageMiddleware } from '@worldbrain/storex/ts/types/middleware'
import SlackStorage from '@worldbrain/memex-common/ts/slack/storage'
import { SlackRetroSyncStorage } from '@worldbrain/memex-common/ts/slack/storage/retro-sync'
import { PublicApiStorage } from '@worldbrain/memex-common/ts/public-api/storage'
import { UploadsStorage } from '@worldbrain/memex-common/ts/uploads/storage'
import { BlueskyStorage } from '@worldbrain/memex-common/ts/bsky/storage'

let shouldLogOperations = false

export function createServerStorageManager(options?: {
    setupMiddleware?(manager: StorageManager): StorageMiddleware[]
    idbImplementation?: IndexedDbImplementation
}) {
    const serverStorageBackend = new DexieStorageBackend({
        dbName: 'memexLocalServer',
        idbImplementation: options?.idbImplementation,
    })
    return createStorageManager(serverStorageBackend, options)
}

export async function createServerStorage(
    storageManager: StorageManager,
    options: {
        autoPkType: 'string' | 'number'
        sharedSyncLog?: SharedSyncLogStorage
        skipApplicationLayer?: boolean
        /**
         * The caller may be composing several Storex module families into one
         * database. In that case registry registration must finish only after
         * all modules have been registered.
         */
        finishInitialization?: boolean
        middleware?: StorageMiddleware[]
        operationExecuter?: (
            storageModuleName: string,
        ) => (params: any) => Promise<any>
    },
): Promise<ServerStorage> {
    try {
        globalThis['setServerStorageLoggingEnabled'] = (value: boolean) =>
            (shouldLogOperations = value)
    } catch (e) {}

    const operationExecuter =
        options.operationExecuter ??
        (() => (stroageModuleName: string) =>
            _defaultOperationExecutor(storageManager))()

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
    const publicApi = new PublicApiStorage({
        storageManager,
        operationExecuter: operationExecuter('publicApi'),
    })
    const uploads = new UploadsStorage({
        storageManager,
        operationExecuter: operationExecuter('uploads'),
    })
    const bluesky = new BlueskyStorage({
        storageManager,
        operationExecuter: operationExecuter('bluesky'),
    })
    const serverStorage: ServerStorage = {
        manager: storageManager,
        modules: {
            uploads,
            sharedSyncLog,
            users,
            contentSharing,
            activityStreams,
            activityFollows,
            contentConversations,
            personalCloud,
            bluesky,
            discordRetroSync,
            discord,
            slackRetroSync,
            slack,
            publicApi,
        },
    }
    registerModuleMapCollections(storageManager.registry, serverStorage.modules)
    if (options.finishInitialization !== false) {
        await storageManager.finishInitialization()
    }

    return serverStorage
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
