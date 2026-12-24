/// <reference types="node" />
import { EventEmitter } from 'events';
import { CollectionDefinitions, CollectionDefinition, CollectionDefinitionMap } from './types/collections';
import { FieldTypeRegistry } from './fields';
export interface RegistryCollections {
    [collName: string]: CollectionDefinition;
}
export interface RegistryCollectionsVersionMap {
    [collVersion: number]: CollectionDefinition[];
}
export declare type SchemaHistory = SchemaHistoryEntry[];
export interface SchemaHistoryEntry {
    version: Date;
    collections: RegistryCollections;
}
export default class StorageRegistry extends EventEmitter {
    collections: RegistryCollections;
    _collectionsByVersion: RegistryCollectionsVersionMap;
    _collectionVersionMap: {
        [name: string]: RegistryCollections;
    };
    fieldTypes: FieldTypeRegistry;
    constructor({ fieldTypes }?: {
        fieldTypes?: FieldTypeRegistry;
    });
    registerCollection(name: string, defs: CollectionDefinitions): void;
    registerCollections(collections: CollectionDefinitionMap): void;
    finishInitialization(): Promise<void>;
    get collectionVersionMap(): {
        [name: string]: RegistryCollections;
    };
    getCollectionsByVersion(targetVersion: Date): RegistryCollections;
    get collectionsByVersion(): RegistryCollectionsVersionMap;
    getSchemaHistory(): SchemaHistory;
    _preprocessFieldTypes(def: CollectionDefinition): void;
    _preprocessCollectionIndices(collectionName: string, def: CollectionDefinition): void;
    _autoAssignCollectionPk(def: CollectionDefinition): void;
    _preprocessCollectionRelationships(name: string, def: CollectionDefinition): void;
    _connectReverseRelationships(): void;
    _deprecationWarning(message: any): void;
}
