import { ObjectCleaner, ObjectCleanerPurpose } from './types';
export declare function makeCleanerChain(cleaners: ObjectCleaner[]): ObjectCleaner;
export declare const _cleanFullTextIndexFieldsForWrite: ({ purpose, }: {
    purpose: ObjectCleanerPurpose;
}) => ObjectCleaner;
export declare function _makeCustomFieldCleaner(options: {
    purpose: ObjectCleanerPurpose;
}): ObjectCleaner;
export declare const _cleanFieldAliasesForWrites: ObjectCleaner;
export declare const _cleanFieldAliasesForReads: ObjectCleaner;
