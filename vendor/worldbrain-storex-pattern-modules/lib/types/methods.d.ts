import { PrimitiveFieldType, CollectionDefinition } from "@worldbrain/storex";
export declare type PublicMethodDefinitions = {
    [name: string]: PublicMethodDefinition;
};
export interface PublicMethodDefinition {
    type: 'query' | 'mutation';
    args: PublicMethodArgs;
    returns: PublicMethodValueType | 'void';
}
export declare type PublicMethodArgs = {
    [name: string]: PublicMethodArg;
};
export declare type PublicMethodArg = PublicMethodValue<PublicMethodDetailedArg>;
export declare type PublicMethodDetailedArg = PublicMethodDetailedValue & {
    positional?: true;
};
export declare type PublicMethodValues = {
    [key: string]: PublicMethodValue;
};
export declare type PublicMethodValue<Detailed = PublicMethodDetailedValue, ValueType = PublicMethodValueType> = ValueType | Detailed;
export declare type PublicMethodDetailedValue<ValueType = PublicMethodValueType> = {
    type: ValueType;
    optional?: boolean;
};
export declare const isDetailedPublicMethodValue: (arg: PublicMethodValue<PublicMethodDetailedValue<PublicMethodValueType>, PublicMethodValueType>) => arg is PublicMethodDetailedValue<PublicMethodValueType>;
export declare const ensureDetailedPublicMethodValue: (arg: PublicMethodValue<PublicMethodDetailedValue<PublicMethodValueType>, PublicMethodValueType>) => PublicMethodDetailedValue<PublicMethodValueType>;
export declare type PublicMethodValueType = PublicMethodScalarType | PublicMethodCollectionType | PublicMethodArrayType | PublicMethodObjectType;
export declare type PublicMethodScalarType = PrimitiveFieldType;
export declare type PublicMethodArrayType = {
    array: PublicMethodValueType;
};
export declare const isPublicMethodArrayType: (valueType: PublicMethodValueType) => valueType is PublicMethodArrayType;
export declare type PublicMethodObjectType = {
    object: PublicMethodValues;
    singular: string;
};
export declare const isPublicMethodObjectType: (valueType: PublicMethodValueType) => valueType is PublicMethodObjectType;
export declare type PublicMethodCollectionType = {
    collection: string;
};
export declare const isPublicMethodCollectionType: (valueType: PublicMethodValueType) => valueType is PublicMethodCollectionType;
export interface StorageModuleHistory {
    collections: {
        [name: string]: Array<CollectionDefinition>;
    };
}
