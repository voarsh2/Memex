import type StorageManager from '@worldbrain/storex/ts'
import type { OperationBatch } from '@worldbrain/storex/ts'
import type { CustomListTree } from '../../types/core-data-types/client'

export async function deleteListTreeAndAllAssociatedData(params: {
    storageManager: StorageManager
    getAllNodesInTree(): Promise<
        Array<Pick<CustomListTree, 'listId'> & { remoteListId: string | null }>
    >
}): Promise<void> {
    const listTrees = await params.getAllNodesInTree()

    // Reverse so that we delete nodes starting from the leaves
    listTrees.reverse()
    const batch: OperationBatch = []
    for (const listTree of listTrees) {
        // TODO: add proper tree link target support
        const listId = listTree.listId
        batch.push(
            {
                collection: 'annotListEntries',
                operation: 'deleteObjects',
                where: { listId },
            },
            {
                collection: 'pageListEntries',
                operation: 'deleteObjects',
                where: { listId },
            },
            {
                collection: 'customListTrees',
                operation: 'deleteObjects',
                where: { listId },
            },
            {
                collection: 'customListDescriptions',
                operation: 'deleteObjects',
                where: { listId },
            },
            {
                collection: 'customLists',
                operation: 'deleteObjects',
                where: { id: listId },
            },
            {
                collection: 'sharedListMetadata',
                operation: 'deleteObjects',
                where: { localId: listId },
            },
        )

        if (listTree.remoteListId != null) {
            batch.push(
                {
                    collection: 'followedListEntry',
                    operation: 'deleteObjects',
                    where: { followedList: listTree.remoteListId },
                },
                {
                    collection: 'followedList',
                    operation: 'deleteObjects',
                    where: { sharedList: listTree.remoteListId },
                },
            )
        }
    }

    await params.storageManager.backend.executeBatch(batch)
}
