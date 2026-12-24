import StorageRegistry from './registry';
import { FieldTypeRegistry } from './fields';
import { StorageMiddleware } from './types/middleware';
import { StorageBackend } from './types/backend';
import StorageManagerInterface, { StorageCollection } from './types/manager';
export { default as StorageRegistry } from './registry';
export default class StorageManager implements StorageManagerInterface {
    registry: StorageRegistry;
    backend: StorageBackend;
    private _middleware;
    constructor({ backend, fieldTypes }: {
        backend: StorageBackend;
        fieldTypes?: FieldTypeRegistry;
    });
    setMiddleware(middleware: StorageMiddleware[]): void;
    finishInitialization(): Promise<void>;
    collection(collectionName: string): StorageCollection;
    operation(operationName: string, ...args: any[]): Promise<any>;
}
export * from './types';
