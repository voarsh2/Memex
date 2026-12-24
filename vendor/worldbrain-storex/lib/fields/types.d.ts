import { PrimitiveFieldType } from "../types";
export declare abstract class Field {
    abstract primitiveType: PrimitiveFieldType;
    prepareForStorage(input: any): Promise<any>;
    prepareFromStorage(stored: any): Promise<any>;
}
