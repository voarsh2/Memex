export interface RelationshipType {
}
export interface ChildOfRelationship extends RelationshipType {
    alias?: string;
    sourceCollection?: string;
    targetCollection?: string;
    fieldName?: string;
    reverseAlias?: string;
    single?: boolean;
}
export interface MultipleChildOfRelationship extends ChildOfRelationship {
    childOf: string;
}
export interface SingleChildOfRelationship extends ChildOfRelationship {
    singleChildOf: string;
}
export declare const isChildOfRelationship: (relationship: any) => relationship is ChildOfRelationship;
export declare const getChildOfRelationshipTarget: (relationship: ChildOfRelationship) => string;
export interface ConnectsRelationship extends RelationshipType {
    connects: [string, string];
    aliases?: [string, string];
    fieldNames?: [string, string];
    reverseAliases?: [string, string];
}
export declare const isConnectsRelationship: (relationship: Relationship) => relationship is ConnectsRelationship;
export declare const isConnectsCollection: (relationships: Relationships) => boolean;
export declare const getOtherCollectionOfConnectsRelationship: (relationship: ConnectsRelationship, thisCollection: any) => string;
export declare type Relationship = SingleChildOfRelationship | MultipleChildOfRelationship | ConnectsRelationship;
export declare type Relationships = Relationship[];
export declare type RelationshipsByAlias = {
    [alias: string]: Relationship;
};
export declare type RelationshipReference = {
    relationship: string;
};
export declare const isRelationshipReference: (reference: any) => reference is RelationshipReference;
