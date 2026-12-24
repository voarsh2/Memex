import { CollectionDefinition } from "@worldbrain/storex";
import { StorageOperationWatcher, StorageChangePk } from "./types";
export declare function _getChangeWhere(pk: StorageChangePk, collectionDefinition: CollectionDefinition): {
    [key: string]: {
        $in: any;
    };
};
export declare const DEFAULT_OPERATION_WATCHERS: {
    createObject: StorageOperationWatcher;
    updateObject: StorageOperationWatcher;
    updateObjects: StorageOperationWatcher;
    deleteObject: StorageOperationWatcher;
    deleteObjects: StorageOperationWatcher;
    executeBatch: StorageOperationWatcher;
};
