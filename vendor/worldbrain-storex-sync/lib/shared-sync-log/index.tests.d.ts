import { SharedSyncLog } from './types';
export declare function runTests(options: {
    createLog: () => Promise<SharedSyncLog>;
    cleanUp?: () => Promise<void>;
}): Promise<void>;
