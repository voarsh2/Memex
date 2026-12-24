import { StorageModuleCollections } from './';
export interface CollectionVersionMapEntry {
    moduleVersion: Date;
    applicationVersion: Date;
}
export declare function mapCollectionVersions(options: {
    collectionDefinitions: StorageModuleCollections;
    mappings: Array<CollectionVersionMapEntry>;
}): any;
