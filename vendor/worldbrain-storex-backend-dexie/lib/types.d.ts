import { Dexie } from 'dexie';
import { CollectionDefinition } from '@worldbrain/storex';
export interface DexieMongoify extends Dexie {
    collection: <T>(name: string) => {
        find(query: any): Dexie.Collection<T, any>;
        count(query: any): Promise<number>;
        update(query: any, update: any): Promise<{
            modifiedCount: number;
        }>;
        remove(query: any): Promise<{
            deletedCount: number;
        }>;
    };
}
export interface DexieSchema {
    dexieSchemaVersion: number;
    storexSchemaVersion: Date;
    schema: {
        [collName: string]: string;
    };
}
export declare type UpdateOpApplier<V = any> = (object: any, key: string, value: V) => void;
export interface UpdateOps {
    $inc: UpdateOpApplier<number>;
    $mul: UpdateOpApplier<number>;
    $rename: UpdateOpApplier;
    $set: UpdateOpApplier;
    $unset: UpdateOpApplier;
    $min: UpdateOpApplier;
    $max: UpdateOpApplier;
    $addToSet: UpdateOpApplier;
    $pop: UpdateOpApplier;
    $push: UpdateOpApplier;
    $pull: UpdateOpApplier;
    $pullAll: UpdateOpApplier;
    $slice: UpdateOpApplier;
    $sort: UpdateOpApplier;
}
export declare type ObjectCleanerPurpose = 'query-where' | 'create' | 'update' | 'read';
export declare type ObjectCleaner = (object: any, options: ObjectCleanerOptions) => Promise<any>;
export declare type ObjectCleanerOptions = {
    collectionDefinition: CollectionDefinition;
    stemmerSelector: StemmerSelector;
};
export declare type Stemmer = (text: string) => Set<string>;
export declare type StemmerSelector = (opts: {
    collectionName: string;
    fieldName: string;
}) => Stemmer | null;
export declare type SchemaPatcher = (schema: DexieSchema[]) => DexieSchema[];
