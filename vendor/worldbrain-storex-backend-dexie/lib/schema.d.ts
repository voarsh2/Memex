import StorageRegistry from '@worldbrain/storex/lib/registry';
import { DexieSchema } from './types';
export declare const getTermsIndex: (fieldName: string) => string;
export declare function getDexieHistory(storageRegistry: StorageRegistry): DexieSchema[];
