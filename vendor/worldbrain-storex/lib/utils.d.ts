import StorageRegistry from "./registry";
export declare function pluralize(singular: string): any;
export declare type CreateObjectDissection = {
    objects: any[];
};
export declare function dissectCreateObjectOperation(operationDefinition: any, registry: StorageRegistry, options?: {
    generatePlaceholder?: () => string | number;
}): CreateObjectDissection;
export declare function convertCreateObjectDissectionToBatch(dissection: CreateObjectDissection): any[];
export declare function reconstructCreatedObjectFromBatchResult(args: {
    object: any;
    collection: string;
    storageRegistry: StorageRegistry;
    operationDissection: CreateObjectDissection;
    batchResultInfo: any;
}): void;
export declare function setIn(obj: any, path: Array<string | number>, value: any): void;
export declare function getObjectPk(object: any, collection: string, registry: StorageRegistry): any;
export declare function getObjectWithoutPk(object: any, collection: string, registry: StorageRegistry): any;
export declare function setObjectPk(object: any, pk: any, collection: string, registry: StorageRegistry): any;
