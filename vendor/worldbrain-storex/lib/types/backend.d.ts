import StorageRegistry from "../registry";
import { StorageBackendFeatureSupport } from "./backend-features";
export declare type CreateSingleOptions = DBNameOptions;
export declare type CreateSingleResult = {
    object?: any;
};
export declare type CreateManyResult = {
    objects?: any[];
};
export declare type CreateManyOptions = DBNameOptions & {
    withNestedObjects?: false;
};
export declare type FindSingleOptions = DBNameOptions & IgnoreCaseOptions & ReverseOptions & {
    fields?: string[];
};
export declare type FindManyOptions = FindSingleOptions & PaginationOptions & SortingOptions;
export declare type CountOptions = DBNameOptions & IgnoreCaseOptions;
export declare type UpdateManyOptions = DBNameOptions;
export declare type UpdateManyResult = any;
export declare type UpdateSingleOptions = DBNameOptions;
export declare type UpdateSingleResult = any;
export declare type DeleteSingleOptions = DBNameOptions;
export declare type DeleteSingleResult = any;
export declare type DeleteManyOptions = DBNameOptions & {
    limit?: number;
};
export declare type DeleteManyResult = any;
export declare type OperationBatch = Array<BatchOperation>;
export declare type BatchOperation = CreateObjectBatchOperation | UpdateObjectsBatchOperation | DeleteObjectsBatchOperation;
export declare type BatchOperationBase = {
    operation: string;
    placeholder?: string;
    replace?: {
        path: string;
        placeholder: string;
    }[];
};
export declare type CollectionBatchOperation = BatchOperationBase & {
    collection: string;
};
export declare type CreateObjectBatchOperation = CollectionBatchOperation & {
    operation: 'createObject';
    args: any;
};
export declare type UpdateObjectsBatchOperation = CollectionBatchOperation & {
    operation: 'updateObjects';
    where: any;
    updates: any;
};
export declare type DeleteObjectsBatchOperation = CollectionBatchOperation & {
    operation: 'deleteObjects';
    where: any;
};
export declare type IgnoreCaseOptions = {
    ignoreCase?: string[];
};
export declare type ReverseOptions = {
    reverse?: boolean;
};
export declare type DBNameOptions = {
    database?: string;
};
export declare type PaginationOptions = {
    limit?: number;
    skip?: number;
};
export declare type SortingOptions = {
    order?: Array<[string, 'asc' | 'desc']>;
};
export declare const COLLECTION_OPERATIONS: Set<string>;
export declare function _parseIdentifier(identifier: string): {
    project: string;
    backend: string;
    operation: string;
};
export declare abstract class StorageBackend {
    readonly type: string;
    readonly pluggableOperations: Set<string>;
    features: StorageBackendFeatureSupport;
    customFeatures: {
        [name: string]: true;
    };
    protected registry: StorageRegistry;
    private operations;
    configure({ registry }: {
        registry: StorageRegistry;
    }): void;
    use(plugin: StorageBackendPlugin<any>): void;
    cleanup(): Promise<any>;
    migrate({ database }?: {
        database?: any;
    }): Promise<any>;
    abstract createObject(collection: string, object: any, options?: CreateSingleOptions): any;
    abstract findObjects<T>(collection: string, query: any, options?: FindManyOptions): Promise<Array<T>>;
    findObject<T>(collection: string, query: any, options?: FindSingleOptions): Promise<T | null>;
    countObjects(collection: string, query: any, options?: CountOptions): Promise<number>;
    abstract updateObjects(collection: string, query: any, updates: any, options?: UpdateManyOptions): Promise<UpdateManyResult>;
    updateObject(collection: string, object: any, updates: any, options?: UpdateSingleOptions): Promise<UpdateSingleResult>;
    abstract deleteObjects(collection: string, query: any, options?: DeleteManyOptions): Promise<DeleteManyResult>;
    deleteObject(collection: string, object: any, options?: DeleteSingleOptions): Promise<DeleteSingleResult>;
    executeBatch(batch: OperationBatch): Promise<{
        info: any;
    }>;
    supports(feature: string): boolean;
    operation(operation: string, ...args: any[]): Promise<any>;
    registerOperation(identifier: string, operation: (...args: any[]) => Promise<any>): void;
}
export declare class StorageBackendPlugin<Backend> {
    backend: Backend;
    install(backend: Backend): void;
}
export declare function _validateOperationRegistration(identifier: any, backend: StorageBackend): boolean;
