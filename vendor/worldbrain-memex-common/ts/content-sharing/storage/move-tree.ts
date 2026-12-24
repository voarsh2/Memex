import type { AutoPk } from '../../storage/types'
import { ROOT_NODE_PARENT_ID, forEachTreeTraverseAsync } from '../tree-utils'

// TODO: This needs a bit of work to make it make more sense. Basically when you move a tree the same general logic pattern
//  happens on the client (customListTrees), the sync translation layer (personalListTree), and the shared storage layer (sharedListTree).
//  The logic was somewhat complex enough that I wanted to unify it instead of having 3 separate implementations, which may all
//  need to change together.
export async function moveTree<T>({
    nodeId,
    newParentNodeId,
    ...deps
}: {
    nodeId: AutoPk
    newParentNodeId: AutoPk | null
    selectNodeId: (node: T) => AutoPk
    selectNodeParentId: (node: T) => AutoPk | null
    retrieveNode: (listId: AutoPk) => Promise<T | null>
    createNode: (listId: AutoPk, parentNode: T | null) => Promise<T>
    /** Currently this is only used on the given root node - not used for any node in the tree */
    isNodeALeaf: (node: T) => boolean
    updateNodesParent: (node: T, parentNode: T | null) => void
    getChildrenOfNode: (node: T) => Promise<T[]>
    /** Should throw error if parent node not suitable */
    assertSuitableParent: (node?: T) => void
}): Promise<void> {
    const nodeCache = new Map<AutoPk, T>()
    const getNodeById = async (id: AutoPk): Promise<T | null> => {
        const cached = nodeCache.get(id)
        if (cached) {
            return cached
        }
        const node = await deps.retrieveNode(id)
        nodeCache.set(id, node)
        return node
    }

    const createNode = async (id: AutoPk, parentNode?: T): Promise<void> => {
        const node = await deps.createNode(id, parentNode ?? null)
        nodeCache.set(id, node)
    }

    const newParentNode =
        newParentNodeId != null ? await getNodeById(newParentNodeId) : null
    // If the parent node doesn't have list tree data, it's old pre-nested lists data, so create it
    if (!newParentNode && newParentNodeId != null) {
        await createNode(newParentNodeId)
    }

    deps.assertSuitableParent(newParentNode)

    const nodeToChange = await getNodeById(nodeId)
    // If the node to change doesn't have list tree data, then it's old pre-nested lists data, which is guaranteed to have no descendants - so just create it and finish up
    if (!nodeToChange) {
        const parentNode =
            newParentNodeId != null
                ? await getNodeById(newParentNodeId)
                : undefined
        await createNode(nodeId, parentNode)
        return
    }

    if (deps.isNodeALeaf(nodeToChange)) {
        deps.updateNodesParent(nodeToChange, null)
        return
    }

    // TODO: Read all the descendents via a "path" startsWith findAll query, once the storex backends support these queries.
    //  Then do a non-async `forEachTreeTraverse` over them in memory
    await forEachTreeTraverseAsync({
        root: nodeToChange as T,
        concurrent: true,
        getChildren: async (node) => {
            const children = await deps.getChildrenOfNode(node)
            // Ensure the cached version is used for each child, if already there, as their links get updated in each iteration
            return children.map((child) => {
                const childId = deps.selectNodeId(child)
                const existing = nodeCache.get(childId)
                if (!existing) {
                    nodeCache.set(childId, child)
                }
                return existing ?? child
            })
        },
        cb: async (node, i) => {
            // We want to manually point the root to the new parent, then cascade that change down through descendents
            const parentListId =
                i === 0
                    ? newParentNodeId ?? ROOT_NODE_PARENT_ID
                    : deps.selectNodeParentId(node)
            const parentNode =
                parentListId !== ROOT_NODE_PARENT_ID
                    ? await getNodeById(parentListId)
                    : null

            deps.updateNodesParent(node, parentNode)
        },
    })
}
