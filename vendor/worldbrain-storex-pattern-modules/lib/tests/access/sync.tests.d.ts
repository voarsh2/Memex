import { StorageModule, StorageModuleConfig, StorageModuleConstructorArgs } from '../../';
import { CollectionDefinitionMap } from '@worldbrain/storex';
import { StorageOperationDefinitions, AccessRules } from '../../types';
export interface SharedSyncLog {
    createDeviceId(options: {
        userId: any;
        sharedUntil: number;
    }): Promise<string>;
    writeEntries(entries: SharedSyncLogEntry[]): Promise<void>;
    getUnsyncedEntries(options: {
        deviceId: any;
    }): Promise<SharedSyncLogEntry[]>;
    markAsSeen(entries: Array<{
        deviceId: any;
        createdOn: number;
    }>, options: {
        deviceId: any;
    }): Promise<void>;
}
export interface SharedSyncLogEntry {
    userId: any;
    deviceId: any;
    createdOn: number;
    sharedOn: number;
    data: string;
}
export declare class SharedSyncLogStorage extends StorageModule implements SharedSyncLog {
    private autoPkType;
    constructor(options: StorageModuleConstructorArgs & {
        autoPkType: 'string' | 'int';
    });
    getConfig: () => StorageModuleConfig;
    createDeviceId(options: {
        userId: any;
        sharedUntil: number;
    }): Promise<string>;
    writeEntries(entries: SharedSyncLogEntry[]): Promise<void>;
    getUnsyncedEntries(options: {
        deviceId: any;
    }): Promise<SharedSyncLogEntry[]>;
    markAsSeen(entries: Array<{
        deviceId: any;
        createdOn: number;
    }>, options: {
        creatorId: any;
        deviceId: any;
        now: number;
    }): Promise<void>;
}
export declare function createSharedSyncLogConfig(options: {
    autoPkType: 'int' | 'string';
    collections?: CollectionDefinitionMap;
    operations?: StorageOperationDefinitions;
    accessRules?: AccessRules;
}): StorageModuleConfig;
