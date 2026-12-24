import 'dexie-mongoify';
import { StorageRegistry, CollectionDefinition } from '@worldbrain/storex';
import { CreateObjectDissection } from '@worldbrain/storex/lib/utils';
import * as backend from '@worldbrain/storex/lib/types/backend';
import { DexieMongoify } from './types';
import { StorageBackendFeatureSupport } from '@worldbrain/storex/lib/types/backend-features';
import { StemmerSelector, Stemmer, SchemaPatcher } from './types';
export { Stemmer, StemmerSelector, SchemaPatcher } from './types';
export interface IndexedDbImplementation {
    factory: IDBFactory;
    range: new () => IDBKeyRange;
}
export interface DexieStorageBackendOptions {
    dbName: string;
    stemmer?: Stemmer;
    stemmerSelector?: StemmerSelector;
    idbImplementation?: IndexedDbImplementation;
    schemaPatcher?: SchemaPatcher;
    legacyMemexCompatibility?: boolean;
}
export declare class DexieStorageBackend extends backend.StorageBackend {
    private options;
    features: StorageBackendFeatureSupport;
    private dbName;
    private idbImplementation;
    private dexie;
    private stemmerSelector;
    private hasStemmer;
    private hasCustomStemmerSelector;
    private schemaPatcher;
    private initialized;
    private readObjectCleaner;
    private createObjectCleaner;
    private updateObjectCleaner;
    private whereObjectCleaner;
    constructor(options: DexieStorageBackendOptions);
    get dexieInstance(): DexieMongoify;
    configure({ registry }: {
        registry: StorageRegistry;
    }): void;
    supports(feature: string): boolean;
    _onRegistryInitialized: () => void;
    _validateRegistry(): void;
    _initDexie: () => void;
    migrate({ database }?: {
        database?: string;
    }): Promise<void>;
    cleanup(): Promise<any>;
    rawCreateObjects(collection: string, objects: any[], options: backend.CreateManyOptions): Promise<backend.CreateManyResult>;
    createObject(collection: string, object: any, options?: backend.CreateSingleOptions): Promise<backend.CreateSingleResult>;
    _complexCreateObject(collection: string, object: any, options: backend.CreateSingleOptions & {
        needsRawCreates: boolean;
    }): Promise<{
        object: any;
    }>;
    _reconstructCreatedObject(object: any, collection: string, operationDissection: CreateObjectDissection, batchResultInfo: any): Promise<void>;
    _rawCreateObject(collection: string, object: any, options?: backend.CreateSingleOptions): Promise<{
        object: any;
    }>;
    private _findIgnoreCase;
    _rawFindObjects<T>(collection: string, query: any, findOpts?: backend.FindManyOptions): Promise<Array<T>>;
    findObjects<T>(collection: string, query: any, findOpts?: backend.FindManyOptions): Promise<Array<T>>;
    streamObjects<T>(collection: string): AsyncGenerator<T | undefined, void, unknown>;
    updateObjects(collection: string, where: any, updates: any, options?: backend.UpdateManyOptions): Promise<backend.UpdateManyResult>;
    deleteObjects(collection: string, query: any, options?: backend.DeleteManyOptions): Promise<backend.DeleteManyResult>;
    countObjects(collection: string, query: any): Promise<number>;
    executeBatch(batch: backend.OperationBatch): Promise<{
        info: {};
    } | {
        info: null;
    }>;
    transaction(options: {
        collections: string[];
    }, body: Function): Promise<any>;
    _rawExecuteBatch(batch: backend.OperationBatch, options: {
        needsRawCreates: boolean;
    }): Promise<{
        info: {};
    }>;
    operation(name: string, ...args: any[]): Promise<any>;
    _prepareOperation(options: {
        operationName: string;
        collection: string;
    }): {
        collectionDefinition: CollectionDefinition;
    };
}
