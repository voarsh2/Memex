import type StorageManager from '@worldbrain/storex/ts'
import type { StorageMiddleware } from '@worldbrain/storex/ts/types/middleware'
import { ChangeWatchMiddleware } from '@worldbrain/storex-middleware-change-watcher/ts'
import type { StorageOperationEvent } from '@worldbrain/storex-middleware-change-watcher/ts/types'
import { WATCHED_COLLECTIONS } from './constants'
import type { BackgroundModules } from 'src/background-script/setup'
import {
    ListTreeMiddleware,
    initListTreeOperationWatchers,
} from '@worldbrain/memex-common/ts/content-sharing/storage/list-tree-middleware'

export function setStorageMiddleware(
    storageManager: StorageManager,
    bgModules: Pick<
        BackgroundModules,
        'personalCloud' | 'backupModule' | 'contentSharing' | 'customLists'
    >,
    options?: {
        modifyMiddleware?: (
            middleware: StorageMiddleware[],
        ) => StorageMiddleware[]
    },
) {
    const modifyMiddleware =
        options?.modifyMiddleware ?? ((middleware) => middleware)
    const watchedCollections = new Set(WATCHED_COLLECTIONS)

    const postProcessChange = async (
        event: StorageOperationEvent<'post'>,
        source: 'local' | 'sync',
    ) => {
        const promises = [
            bgModules.contentSharing.handlePostStorageChange(event, {
                source,
            }),
        ]
        if (source !== 'sync') {
            promises.push(
                bgModules.personalCloud.handlePostStorageChange(event),
                bgModules.backupModule.handlePostStorageChange(event),
            )
        }
        await Promise.all(promises)
    }

    // The space itself, and every space nested in it
    const listIdsInTree = async (localListId: number) => {
        try {
            const nodes =
                await bgModules.customLists.storage.getAllNodesInTreeByList({
                    rootLocalListId: localListId,
                })
            return nodes
                .map((node) => node.listId)
                .filter((listId) => listId != null)
        } catch (err) {
            return [localListId] // A space which has no tree yet
        }
    }

    const listTreeMiddleware = new ListTreeMiddleware({
        moveTree: async (args) =>
            bgModules.personalCloud.captureListTreeWrite({
                listIds: await listIdsInTree(args.localListId),
                collections: ['customListTrees'],
                write: () =>
                    bgModules.customLists.storage.updateListTreeParent(args),
            }),
        deleteTree: async (args) =>
            bgModules.personalCloud.captureListTreeWrite({
                listIds: await listIdsInTree(args.localListId),
                collections: [
                    'annotListEntries',
                    'pageListEntries',
                    'customListTrees',
                    'customListDescriptions',
                    'customLists',
                    'sharedListMetadata',
                ],
                write: () =>
                    bgModules.contentSharing.performDeleteListAndAllAssociatedData(
                        args,
                    ),
            }),
    })

    const changeWatchMiddleware = new ChangeWatchMiddleware({
        storageManager,
        customOperationWatchers: initListTreeOperationWatchers({
            handleListTreeStorageChange: (update) =>
                bgModules.personalCloud.handleListTreeStorageChange(update),
        }),
        shouldWatchCollection: (collection) =>
            watchedCollections.has(collection),
        postprocessOperation: async (event) => {
            await postProcessChange(event, 'local')
        },
    })

    let shouldLogStorageOperations =
        process.env.LOG_STORAGE_OPERATIONS === 'true'
    const setStorageLoggingEnabled = (value: boolean) =>
        (shouldLogStorageOperations = value)

    storageManager.setMiddleware(
        modifyMiddleware([
            createOperationLoggingMiddleware({
                shouldLog: () => shouldLogStorageOperations,
            }),
            changeWatchMiddleware,
            listTreeMiddleware,
        ]),
    )

    // const syncChangeWatchMiddleware = new ChangeWatchMiddleware({
    //     storageManager,
    //     shouldWatchCollection: (collection) =>
    //         syncedCollections.has(collection),
    //     postprocessOperation: async (event) => {
    //         await postProcessChange(event, 'sync')
    //     },
    // })
    // options.syncService.executeReconciliationOperation = async (
    //     operationName: string,
    //     ...operationArgs: any[]
    // ) => {
    //     return syncChangeWatchMiddleware.process({
    //         operation: [operationName, ...operationArgs],
    //         extraData: {},
    //         next: {
    //             process: (context) => {
    //                 return storageManager.backend.operation(
    //                     context.operation[0],
    //                     ...context.operation.slice(1),
    //                 )
    //             },
    //         },
    //     })
    // }

    return {
        setStorageLoggingEnabled,
    }
}

export function createOperationLoggingMiddleware(options: {
    shouldLog: () => boolean
}): StorageMiddleware {
    return {
        process: async (context) => {
            const next = () =>
                context.next.process({
                    operation: context.operation,
                })
            if (!options.shouldLog()) {
                return next()
            }
            const info: string[] = [context.operation[0]]
            if (typeof context.operation[1] === 'string') {
                info.push(context.operation[1])
            }

            try {
                const result = await next()

                console['log']('done operation', {
                    operation: context.operation,
                    result,
                })
                return result
            } catch (e) {
                console['log']('failed operation', {
                    operation: context.operation,
                    result: 'error',
                })
                throw e
            }
        },
    }
}
