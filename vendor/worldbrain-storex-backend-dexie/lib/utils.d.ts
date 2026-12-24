import { StorageRegistry, OperationBatch, CollectionDefinition } from '@worldbrain/storex';
export declare function _flattenBatch(originalBatch: OperationBatch, registry: StorageRegistry): any[];
export declare function normalizeOptionalFields(object: any, collectionDefinition: CollectionDefinition): void;
