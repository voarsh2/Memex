import { PrimitiveFieldType } from '../types';
import { Field } from './types';
export declare class RandomKeyField extends Field {
    primitiveType: PrimitiveFieldType;
    length: number;
    prepareForStorage(input: any): Promise<string>;
    generateCode(): Promise<any>;
}
