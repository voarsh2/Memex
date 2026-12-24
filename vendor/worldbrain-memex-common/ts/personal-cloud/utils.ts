import { StorageRegistry } from '@worldbrain/storex/ts'

export function preprocessPulledObject(params: {
    storageRegistry: StorageRegistry
    collection: string
    object: any
}) {
    const collectionDefinition =
        params.storageRegistry.collections[params.collection]
    if (!collectionDefinition) {
        throw new Error(
            `Got pulled object for non-existing collection: ${params.collection}`,
        )
    }

    for (const [fieldName, fieldDefinition] of Object.entries(
        collectionDefinition.fields,
    )) {
        if (
            fieldDefinition.type === 'datetime' &&
            typeof params.object[fieldName] === 'number'
        ) {
            params.object[fieldName] = new Date(params.object[fieldName])
        }
    }
}
