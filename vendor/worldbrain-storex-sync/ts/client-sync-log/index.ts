import sortBy from 'lodash/sortBy'
import { StorageModule, StorageModuleConfig } from '@worldbrain/storex-pattern-modules'
import { ClientSyncLogEntry } from "./types"
import { SharedSyncLogEntry } from '../shared-sync-log/types';

// Existing installs have this store keyed on [deviceId+createdOn]. IndexedDB
// can't change a primary key, so these three shapes must stay as they are.
const fieldsV1 = {
    deviceId: { type: 'string' },
    createdOn: { type: 'timestamp' },
    collection: { type: 'string' },
    pk: { type: 'json' },
    field: { type: 'string', optional: true },
    operation: { type: 'string' },
    value: { type: 'json', optional: true },
} as const
const fieldsV2 = {
    ...fieldsV1,
    sharedOn: { type: 'timestamp', optional: true }, // when was this sent or received?
    needsIntegration: { type: 'boolean', optional: true },
} as const
const indicesV1 = [
    { field: ['deviceId', 'createdOn'], pk: true },
    { field: ['collection', 'pk'] },
    { field: 'createdOn' },
]
const indicesV2 = [
    ...indicesV1,
    { field: 'sharedOn' },
    { field: 'needsIntegration' },
]

const CLIENT_SYNC_LOG_ENTRY_DEFINITION: any = {
    history: [
        {
            version: new Date('2019-02-05'),
            fields: fieldsV1,
            indices: indicesV1,
        },
        {
            version: new Date('2020-07-15'),
            fields: fieldsV2,
            indices: indicesV2,
        },
    ],
    version: new Date('2020-08-21'),
    fields: fieldsV2,
    indices: [...indicesV2, { field: ['createdOn', 'sharedOn'] }],
}

export class ClientSyncLogStorage extends StorageModule {
    getConfig() : StorageModuleConfig {
        return {
            collections: {
                clientSyncLogEntry: CLIENT_SYNC_LOG_ENTRY_DEFINITION,
            },
            operations: {
                createEntry: {
                    operation: 'createObject',
                    collection: 'clientSyncLogEntry',
                },
                findEntriesCreatedAfter: {
                    operation: 'findObjects',
                    collection: 'clientSyncLogEntry',
                    args: [
                        {createdOn: {$gte: '$timestamp:timestamp'}},
                    ]
                },
                updateSharedUntil: {
                    operation: 'updateObjects',
                    collection: 'clientSyncLogEntry',
                    args: [
                        {createdOn: {$lte: '$until:timestamp'}},
                        {sharedOn: '$sharedOn:timestamp'}
                    ]
                },
                findUnsharedEntries: {
                    operation: 'findObjects',
                    collection: 'clientSyncLogEntry',
                    args: {
                        sharedOn: {$eq: null},
                    }
                },
                markAsIntegrated: {
                    operation: 'updateObjects',
                    collection: 'clientSyncLogEntry',
                    args: [
                        {id: {$in: '$ids:array:pk'}},
                        {needsIntegration: false}
                    ]
                },
                findFirstUnintegratedEntry: {
                    operation: 'findObjects',
                    collection: 'clientSyncLogEntry',
                    args: [
                        { needsIntegration: true },
                        { sort: [['createdOn', 'asc']], limit: 1 }
                    ]
                },
                findEntriesByObjectPk: {
                    operation: 'findObjects',
                    collection: 'clientSyncLogEntry',
                    args: [
                        { collection: '$collection:string', pk: '$pk' },
                        { sort: [['createdOn', 'asc']] }
                    ]
                }
            }
        }
    }

    async insertEntries(entries : ClientSyncLogEntry[]) {
        for (const entry of entries) {
            await this.operation('createEntry', entry)
        }
    }

    async insertReceivedEntries(sharedEntries : SharedSyncLogEntry[], options : {now : number}) {
        await this.insertEntries(sharedEntries.map(sharedEntry => {
            const data = JSON.parse(sharedEntry.data)
            const clientEntry : ClientSyncLogEntry = {
                createdOn: sharedEntry.createdOn,
                sharedOn: options.now,
                needsIntegration: true,
                operation: data.operation,
                collection: data.collection,
                pk: data.pk,
                field: data.field,
                value: data.value,
            }
            return clientEntry
        }))
    }

    async getEntriesCreatedAfter(timestamp : number) : Promise<ClientSyncLogEntry[]> {
        return sortBy(await this.operation('findEntriesCreatedAfter', {timestamp}), 'createdOn')
    }

    async updateSharedUntil({until, sharedOn} : {until : number, sharedOn : number}) {
        await this.operation('updateSharedUntil', {until, sharedOn})
    }

    async getUnsharedEntries() : Promise<ClientSyncLogEntry[]> {
        return sortBy(await this.operation('findUnsharedEntries', {}), 'createdOn')
    }

    async markAsIntegrated(entries : ClientSyncLogEntry[]) {
        await this.operation('markAsIntegrated', {ids: entries.map(entry => entry.id)})
    }

    async getNextEntriesToIntgrate() : Promise<ClientSyncLogEntry[]> {
        const firstEntryList = await this.operation('findFirstUnintegratedEntry', {})
        if (!firstEntryList.length) {
            return null
        }

        const firstEntry = firstEntryList[0]
        const entries = await this.operation('findEntriesByObjectPk', {collection: firstEntry.collection, pk: firstEntry.pk})
        return entries
    }
}
