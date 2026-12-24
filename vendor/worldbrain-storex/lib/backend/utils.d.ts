import { StorageRegistry } from '..';
export declare function augmentCreateObject(rawCreateObject: any, { registry }: {
    registry: StorageRegistry;
}): (collection: string, object: any, options?: any) => Promise<{
    object: any;
}>;
