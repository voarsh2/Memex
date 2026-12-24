import StorageManager, { StorageBackend } from "@worldbrain/storex";
import { RegistryCollections } from "@worldbrain/storex/lib/registry";
import { StorageModule } from ".";
export declare function setupStorexTest<T extends {
    [name: string]: StorageModule;
}>(options: {
    modules: {
        [name: string]: (options: {
            storageManager: StorageManager;
        }) => StorageModule;
    };
    collections?: RegistryCollections;
    dbName?: string;
    backend?: StorageBackend;
}): Promise<{
    storageManager: StorageManager;
    modules: T;
}>;
