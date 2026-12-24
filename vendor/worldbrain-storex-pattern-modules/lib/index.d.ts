import StorageManager, { StorageRegistry } from '@worldbrain/storex';
import { StorageModuleConstructorArgs, StorageModuleDebugConfig, StorageModuleConfig, StorageModuleHistory } from './types';
export * from './types';
export interface StorageModuleInterface {
    getConfig(): StorageModuleConfig;
}
export declare abstract class StorageModule implements StorageModuleInterface {
    private _operationExecuter?;
    private _config;
    debug: boolean | StorageModuleDebugConfig;
    constructor({ storageManager, operationExecuter }: StorageModuleConstructorArgs);
    abstract getConfig(): StorageModuleConfig;
    private _initConfig;
    get collections(): import("./types").StorageModuleCollections;
    get operations(): import("./types").StorageOperationDefinitions;
    protected operation(name: string, context: {
        [key: string]: any;
    }, _method?: string): Promise<any>;
}
export declare function registerModuleMapCollections(collectionRegistry: StorageRegistry, modules: {
    [name: string]: StorageModuleInterface;
}, options?: {
    version?: Date;
}): void;
export declare function registerModuleCollections(collectionRegistry: StorageRegistry, storageModule: StorageModuleInterface, options?: {
    version?: Date;
}): void;
export declare function _defaultOperationExecutor(storageManager: StorageManager): ({ name, render, debug }: {
    name: string;
    render: () => any;
    debug?: boolean | StorageModuleDebugConfig;
}) => Promise<any>;
export declare function _debugOperation(stage: 'pre-op' | 'post-op', moduleOperation: string, backendOperation: string, args: any[], result: any | undefined, config: boolean | StorageModuleDebugConfig): void;
export declare function _renderOperation(operation: any, context: any, options?: {
    removeUndefinedValues?: boolean;
}): any[];
export declare function _autoGenerateOperations(storageModule: StorageModule): void;
export declare function withHistory(moduleConfig: StorageModuleConfig & {
    history: StorageModuleHistory;
}): StorageModuleConfig;
