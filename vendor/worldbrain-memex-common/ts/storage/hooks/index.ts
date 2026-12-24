import type fetch from 'node-fetch'
import type StorageManager from '@worldbrain/storex/ts'
import type { ChangeWatchMiddlewareSettings } from '@worldbrain/storex-middleware-change-watcher'
import type { StorageChange } from '@worldbrain/storex-middleware-change-watcher/ts/types'
import type {
    StorageHookContext,
    StorageHook,
    StorageHooks,
    StorageHookOperation,
} from './types'
import type { UserReference } from '../../web-interface/types/users'
import type { Services } from '../../services/types'
import type {
    ExceptionCapturer,
    FunctionsConfigGetter,
} from '../../firebase-backend/types'
import { CONTENT_CONVERSATIONS_HOOKS } from '../../content-conversations/storage/hooks'
import { READWISE_INTEGRATION_HOOKS } from '../../readwise-integration/storage/hooks'
import { DISCORD_INTEGRATION_HOOKS } from '../../discord/storage/hooks'
import { SLACK_INTEGRATION_HOOKS } from '../../slack/storage/hooks'
import { DATA_FETCH_HOOKS } from '../../opengraph/storage/hooks'
import { ACTIVITIY_FOLLOWS_HOOKS } from '../../activity-follows/storage/hooks'
import { CONTENT_SHARING_HOOKS } from '../../content-sharing/storage/hooks'
import UserStorage from '../../user-management/storage'
import type { URLNormalizer } from '../../url-utils/normalize/types'

export const STORAGE_HOOKS: StorageHooks = {
    ...DATA_FETCH_HOOKS,
    ...CONTENT_SHARING_HOOKS,
    ...ACTIVITIY_FOLLOWS_HOOKS,
    ...SLACK_INTEGRATION_HOOKS,
    ...DISCORD_INTEGRATION_HOOKS,
    ...READWISE_INTEGRATION_HOOKS,
    ...CONTENT_CONVERSATIONS_HOOKS,
}

type HooksByCollectionAndOperation = {
    [collection: string]: {
        [operation: string]: { hook: StorageHook; pkIndex: string }
    }
}

interface Dependencies {
    fetch: typeof fetch
    getNow: () => number
    normalizeUrl: URLNormalizer
    captureException: ExceptionCapturer
    serverStorageManager: StorageManager
    services: Pick<Services, 'activityStreams'>
    getFunctionsConfig: FunctionsConfigGetter
    getSqlStorageMananager?: () => Promise<StorageManager>
    getCurrentUserReference: () => Promise<UserReference | null>
}

export class StorageHooksChangeWatcher {
    initialized = false
    collectionsToWatch?: Set<string>
    hooksByCollectionAndOperation: HooksByCollectionAndOperation = {}
    dependencies?: Dependencies

    setUp(dependencies: Dependencies) {
        if (this.initialized) {
            throw new Error(`Can't set up storage hooks more than once`)
        }

        this.collectionsToWatch = new Set<string>()
        for (const hook of Object.values(STORAGE_HOOKS)) {
            const { collection } = hook
            const collectionDefinition =
                dependencies.serverStorageManager.registry.collections[
                    collection
                ]
            if (!collectionDefinition) {
                continue
            }

            this.collectionsToWatch.add(collection)
            const pkIndex = collectionDefinition.pkIndex
            if (typeof pkIndex !== 'string') {
                throw new Error(
                    `Can't use storage hooks on collections that don't have a simple primary key ('${collection}').`,
                )
            }

            const collectionHooks: HooksByCollectionAndOperation[keyof HooksByCollectionAndOperation] =
                this.hooksByCollectionAndOperation[collection] ?? {}
            collectionHooks[hook.operation] = { hook, pkIndex }
            this.hooksByCollectionAndOperation[collection] = collectionHooks
        }

        this.dependencies = dependencies
        this.initialized = true
    }

    shouldWatchCollection: ChangeWatchMiddlewareSettings['shouldWatchCollection'] =
        (collection) => {
            return this.collectionsToWatch?.has?.(collection) ?? false
        }

    private constructHookContext<Phase extends 'pre' | 'post'>(deps: {
        userReference: UserReference
        pkIndex: string
        pkValue: string | number
        change: StorageChange<Phase>
    }): StorageHookContext {
        const {
            fetch,
            getNow,
            services,
            normalizeUrl,
            captureException,
            getFunctionsConfig,
            serverStorageManager,
        } = this.dependencies!
        const collectionDefinition =
            serverStorageManager.registry.collections[deps.change.collection]

        return {
            fetch,
            getNow,
            services,
            normalizeUrl,
            captureException,
            objectId: deps.pkValue,
            operation: deps.change.type as StorageHookOperation,
            userReference: deps.userReference,
            collection: deps.change.collection,
            storageManager: serverStorageManager,
            storageModules: {
                users: new UserStorage({
                    storageManager: serverStorageManager,
                }),
            },
            getConfig: getFunctionsConfig,
            // TODO: Implement in-memory version of this
            personalCloudMediaBackend: {
                uploadToMedia: async () => {},
                downloadFromMedia: async () => null,
            },
            getSqlStorageMananager: this.dependencies.getSqlStorageMananager,
            getObject: async () => {
                const isGroupedByUser = !!collectionDefinition.groupBy?.find(
                    (group) => group.key === 'user',
                )

                const baseQuery = { [deps.pkIndex]: deps.pkValue }
                return serverStorageManager.operation(
                    'findObject',
                    deps.change.collection,
                    isGroupedByUser && deps.userReference
                        ? { ...baseQuery, user: deps.userReference.id }
                        : baseQuery,
                )
            },
        }
    }

    preprocessOperation: ChangeWatchMiddlewareSettings['preprocessOperation'] =
        async ({ info }) => {
            const userReference =
                await this.dependencies!.getCurrentUserReference()

            for (const change of info.changes) {
                const collectionHooks =
                    this.hooksByCollectionAndOperation[change.collection]
                if (!collectionHooks) {
                    continue
                }
                const hookInfo = collectionHooks[change.type]
                if (!hookInfo) {
                    continue
                }
                const { hook, pkIndex } = hookInfo

                if (change.type === 'delete') {
                    for (const pk of change.pks) {
                        await hook.function(
                            this.constructHookContext<'pre'>({
                                change,
                                pkIndex,
                                pkValue: pk as string | number,
                                userReference,
                            }),
                        )
                    }
                }
            }
        }

    postprocessOperation: ChangeWatchMiddlewareSettings['postprocessOperation'] =
        async ({ info }) => {
            const userReference =
                await this.dependencies.getCurrentUserReference()

            for (const change of info.changes) {
                const collectionHooks =
                    this.hooksByCollectionAndOperation[change.collection]
                if (!collectionHooks) {
                    continue
                }
                const hookInfo = collectionHooks[change.type]
                if (!hookInfo) {
                    continue
                }
                const { hook, pkIndex } = hookInfo

                if (change.type === 'create') {
                    await hook.function(
                        this.constructHookContext<'post'>({
                            pkValue: change.pk as string | number,
                            userReference,
                            pkIndex,
                            change,
                        }),
                    )
                }
            }
        }
}
