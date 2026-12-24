import { CreateManyOptions, CreateManyResult, StorageRegistry } from "..";
import { StorageBackend, CreateSingleOptions, FindSingleOptions, FindManyOptions, CountOptions, UpdateManyOptions, UpdateSingleOptions, DeleteManyOptions, DeleteSingleOptions, CreateSingleResult, DeleteSingleResult, DeleteManyResult, UpdateSingleResult, UpdateManyResult } from './backend';
export interface StorageCollection {
    createObject(object: any, options?: CreateSingleOptions): Promise<CreateSingleResult>;
    rawCreateObjects(objects: any, options?: CreateManyOptions): Promise<CreateManyResult>;
    findOneObject<T>(query: any, options?: FindSingleOptions): Promise<T | null>;
    findObject<T>(query: any, options?: FindSingleOptions): Promise<T | null>;
    findObjects<T>(query: any, options?: FindManyOptions): Promise<Array<T>>;
    findAllObjects<T>(query: any, options?: FindManyOptions): Promise<Array<T>>;
    countObjects(query: any, options?: CountOptions): Promise<number>;
    updateOneObject(object: any, updates: any, options?: UpdateSingleOptions): Promise<UpdateSingleResult>;
    updateObjects(query: any, updates: any, options?: UpdateManyOptions): Promise<UpdateManyResult>;
    deleteOneObject(object: any, options?: DeleteSingleOptions): Promise<DeleteSingleResult>;
    deleteObjects(query: any, options?: DeleteManyOptions): Promise<DeleteManyResult>;
}
export interface StorageCollectionMap {
    [name: string]: StorageCollection;
}
export default interface StorageManagerInterface {
    registry: StorageRegistry;
    backend: StorageBackend;
    finishInitialization(): Promise<void>;
    collection(collectionName: string): StorageCollection;
    operation(operationName: string, ...args: any[]): Promise<any>;
}
