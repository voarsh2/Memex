import { RelationshipReference } from "./relationships";
export declare type IndexSourceField = string | RelationshipReference;
export declare type IndexSourceFields = IndexSourceField | IndexSourceField[];
export interface IndexDefinition {
    field: IndexSourceFields;
    pk?: boolean;
    unique?: boolean;
    autoInc?: boolean;
    fullTextIndexName?: string;
}
