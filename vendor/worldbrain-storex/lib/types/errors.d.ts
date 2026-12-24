export declare class StorexError extends Error {
    constructor(msg: string);
}
export declare class DeletionTooBroadError extends StorexError {
    collection: string;
    query: any;
    limit: number;
    actual: number;
    deletionTooBroad: boolean;
    constructor(collection: string, query: any, limit: number, actual: number);
}
export declare class UnimplementedError extends StorexError {
}
export declare class InvalidOptionsError extends StorexError {
}
