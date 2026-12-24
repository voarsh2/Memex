import { PrimitiveFieldType } from '../types';
import { Field } from './types';
export declare class UrlField extends Field {
    primitiveType: PrimitiveFieldType;
}
export declare class MediaField extends Field {
    primitiveType: PrimitiveFieldType;
}
export declare class FieldTypeRegistry {
    fieldTypes: {
        [name: string]: {
            new (): Field;
        };
    };
    registerType(name: string, type: {
        new (): Field;
    }): this;
    registerTypes(fieldTypes: {
        [name: string]: {
            new (): Field;
        };
    }): this;
}
export declare function createDefaultFieldTypeRegistry(): FieldTypeRegistry;
