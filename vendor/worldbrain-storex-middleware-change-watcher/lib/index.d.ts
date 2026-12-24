import StorageManager, { CollectionDefinition } from "@worldbrain/storex";
import { StorageMiddlewareContext, StorageMiddleware } from "@worldbrain/storex/lib/types/middleware";
import { StorageOperationWatcher, StorageOperationEvent } from "./types";
export interface ChangeWatchMiddlewareSettings {
    shouldWatchCollection(collection: string): boolean;
    operationWatchers?: {
        [name: string]: StorageOperationWatcher;
    };
    getCollectionDefinition?(collection: string): CollectionDefinition;
    preprocessOperation?(context: StorageOperationEvent<'pre'>): void | Promise<void>;
    postprocessOperation?(context: StorageOperationEvent<'post'>): void | Promise<void>;
}
export declare class ChangeWatchMiddleware implements StorageMiddleware {
    private options;
    enabled: boolean;
    getCollectionDefinition: (collection: string) => CollectionDefinition;
    operationWatchers: {
        [name: string]: StorageOperationWatcher;
    };
    constructor(options: ChangeWatchMiddlewareSettings & {
        storageManager: StorageManager;
    });
    process(context: StorageMiddlewareContext): Promise<any>;
}
