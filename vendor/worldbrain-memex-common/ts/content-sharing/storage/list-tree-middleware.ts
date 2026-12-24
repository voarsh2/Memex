import type { CustomStorageOperationWatcher } from '@worldbrain/storex-middleware-change-watcher/ts/types'
import type { StorageMiddleware } from '@worldbrain/storex/ts/types/middleware'
import { COLLECTION_NAMES as LIST_COLL_NAMES } from '../../storage/modules/lists/constants'
import {
    PersonalCloudListTreeDeleteUpdate,
    PersonalCloudListTreeMoveUpdate,
    PersonalCloudUpdateType,
} from '../../personal-cloud/backend/types'

export const LIST_TREE_OPERATION_ALIASES = {
    moveTree: 'moveListTree',
    deleteTree: 'deleteListTree',
}

export class ListTreeMiddleware implements StorageMiddleware {
    constructor(
        private options: {
            moveTree(args: {
                localListId: number
                newParentListId: number | null
                now?: number
            }): Promise<void>
            deleteTree(args: {
                localListId: number
                now?: number
            }): Promise<void>
        },
    ) {}

    process: StorageMiddleware['process'] = async (context) => {
        const next = () => context.next.process(context)

        if (
            context.operation[0] === LIST_TREE_OPERATION_ALIASES.deleteTree &&
            context.operation[1] === LIST_COLL_NAMES.listTrees
        ) {
            const localListId = context.operation[2]?.localListId as number
            const now = context.operation[2]?.now as number

            if (localListId != null) {
                await this.options.deleteTree({
                    localListId,
                    now,
                })
            }
            return
        }
        if (
            context.operation[0] === LIST_TREE_OPERATION_ALIASES.moveTree &&
            context.operation[1] === LIST_COLL_NAMES.listTrees
        ) {
            const localListId = context.operation[2]?.localListId as number
            const newParentListId = context.operation[2]?.newParentListId as
                | number
                | null
            const now = context.operation[2]?.now as number

            if (localListId != null) {
                await this.options.moveTree({
                    localListId,
                    newParentListId,
                    now,
                })
            }
            return
        }
        return next()
    }
}

/**
 * This handles the sending off of sync updates for custom list tree storex ops.
 * Updates should only send off from the device from which the user action originates from (device A).
 * Other devices should not send of sync updates from updates they receive from device A, else we'd end
 * up in an infinite sync loop.
 */
export const initListTreeOperationWatchers = (options: {
    handleListTreeStorageChange: (
        update:
            | PersonalCloudListTreeMoveUpdate
            | PersonalCloudListTreeDeleteUpdate,
    ) => Promise<void>
}): { [name: string]: CustomStorageOperationWatcher } => ({
    [LIST_TREE_OPERATION_ALIASES.moveTree]: async ([
        opName,
        collection,
        args,
        { skipSync } = { skipSync: false },
    ]) => {
        if (!skipSync) {
            await options.handleListTreeStorageChange({
                type: PersonalCloudUpdateType.ListTreeMove,
                parentLocalListId: args.newParentListId,
                rootNodeLocalListId: args.localListId,
            })
        }
        return {}
    },
    [LIST_TREE_OPERATION_ALIASES.deleteTree]: async ([
        opName,
        collection,
        args,
        { skipSync } = { skipSync: false },
    ]) => {
        if (!skipSync) {
            await options.handleListTreeStorageChange({
                type: PersonalCloudUpdateType.ListTreeDelete,
                rootNodeLocalListId: args.localListId,
            })
        }
        return {}
    },
})
