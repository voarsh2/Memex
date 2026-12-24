import StorageManager, { CollectionDefinition } from "@worldbrain/storex";
import { PublicMethodDefinitions } from "./methods";
import { AccessRules } from "./access-rules";
export * from './methods';
export * from './access-rules';
export declare type StorageModuleConfig = {
    collections?: StorageModuleCollections;
    operations?: StorageOperationDefinitions;
    methods?: PublicMethodDefinitions;
    accessRules?: AccessRules;
};
export declare type StorageModuleConstructorArgs = {
    storageManager: StorageManager;
    operationExecuter?: StorageOperationExecuter;
};
export declare type StorageModuleCollections = {
    [name: string]: CollectionDefinition & {
        history?: Array<CollectionDefinition>;
    };
};
export declare type StorageOperationDefinitions = {
    [name: string]: StorageOperationDefinition;
};
export declare type StorageOperationDefinition = MiscOperationDefinition | CreateObjectDefinition;
export declare type CreateObjectDefinition = {
    operation: 'createObject';
    collection: string;
};
export declare type MiscOperationDefinition = {
    operation: string;
    collection?: string;
    args: {
        [key: string]: any;
    };
};
export declare type StorageOperationExecuter = ({ name, context, method, debug, render }: {
    name: string;
    context: any;
    method: string;
    debug?: boolean | StorageModuleDebugConfig;
    render: () => any;
}) => Promise<any>;
export interface StorageModuleDebugConfig {
    includeReturnValues?: boolean;
    onlyModuleOperations?: string[];
    printDeepObjects?: boolean;
}
