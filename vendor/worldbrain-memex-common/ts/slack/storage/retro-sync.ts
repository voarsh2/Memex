import {
    StorageModule,
    StorageModuleConfig,
} from '@worldbrain/storex-pattern-modules/ts'
import { STORAGE_VERSIONS } from '../../web-interface/storage/versions'
import type { AutoPk } from '../../storage/types'
import type { AutoPkStorageReference } from '../../storage/references'
import type {
    RetroSyncStorage,
    RetroSyncQueueEntry as _RetroSyncQueueEntry,
} from '../../chat-bots/types'

export interface RetroSyncEntryFields {
    channelId: string
    workspaceId: string
}

export type RetroSyncQueueEntry = _RetroSyncQueueEntry<RetroSyncEntryFields>

export type BlankRetroSyncQueueEntry = Omit<RetroSyncQueueEntry, 'id'>

export type RetroSyncEntryReference =
    AutoPkStorageReference<'slack-sync-entry-reference'>

export function createBlankSyncEntry(
    { workspaceId, channelId }: { workspaceId: string; channelId: string },
    requestTimestamp = Date.now(),
): BlankRetroSyncQueueEntry {
    return { workspaceId, channelId, requestTimestamp }
}

export const RETRO_SYNC_QUEUE_COLLECTION = 'slackRetroSyncQueue'

export class SlackRetroSyncStorage
    extends StorageModule
    implements RetroSyncStorage<RetroSyncEntryFields>
{
    getConfig(): StorageModuleConfig {
        return {
            collections: {
                [RETRO_SYNC_QUEUE_COLLECTION]: {
                    version: STORAGE_VERSIONS[15].date,
                    fields: {
                        channelId: { type: 'string' },
                        workspaceId: { type: 'string' },
                        lastSyncedMessageId: { type: 'string', optional: true },
                        lastSyncTimestamp: { type: 'int', optional: true },
                        requestTimestamp: { type: 'int' },
                    },
                },
            },
            operations: {
                getAllSyncEntries: {
                    operation: 'findObjects',
                    collection: RETRO_SYNC_QUEUE_COLLECTION,
                    args: {},
                },
                getSyncEntryByChannel: {
                    operation: 'findObject',
                    collection: RETRO_SYNC_QUEUE_COLLECTION,
                    args: { channelId: '$channelId:string' },
                },
                updateSyncEntry: {
                    operation: 'updateObject',
                    collection: RETRO_SYNC_QUEUE_COLLECTION,
                    args: [
                        { id: '$id:pk' },
                        {
                            lastSyncedMessageId: '$lastSyncedMessageId:string',
                            lastSyncTimestamp: '$lastSyncTimestamp:int',
                        },
                    ],
                },
                createSyncEntry: {
                    operation: 'createObject',
                    collection: RETRO_SYNC_QUEUE_COLLECTION,
                },
                deleteSyncEntry: {
                    operation: 'deleteObject',
                    collection: RETRO_SYNC_QUEUE_COLLECTION,
                    args: { id: '$id:pk' },
                },
            },
        }
    }

    async getAllSyncEntries(): Promise<RetroSyncQueueEntry[]> {
        const result: RetroSyncQueueEntry[] = await this.operation(
            'getAllSyncEntries',
            {},
        )
        return result
    }

    async getSyncEntryByChannel(params: {
        channelId: string
    }): Promise<RetroSyncQueueEntry | null> {
        const result = await this.operation('getSyncEntryByChannel', params)
        return result ?? null
    }

    async updateSyncEntry(
        id: AutoPk,
        lastSyncedMessageId: string,
        lastSyncTimestamp: number,
    ): Promise<void> {
        await this.operation('updateSyncEntry', {
            id,
            lastSyncedMessageId,
            lastSyncTimestamp,
        })
    }

    async createSyncEntry(
        entry: BlankRetroSyncQueueEntry,
    ): Promise<RetroSyncEntryReference> {
        const existing = await this.getSyncEntryByChannel(entry)
        if (existing) {
            return { type: 'slack-sync-entry-reference', id: existing.id }
        }

        const { object } = await this.operation('createSyncEntry', {
            channelId: entry.channelId,
            workspaceId: entry.workspaceId,
            requestTimestamp: entry.requestTimestamp,
            lastSyncTimestamp: entry.lastSyncTimestamp ?? null,
            lastSyncedMessageId: entry.lastSyncedMessageId ?? null,
        })
        return { type: 'slack-sync-entry-reference', id: object.id }
    }

    async deleteSyncEntry(entry: RetroSyncQueueEntry): Promise<void> {
        await this.operation('deleteSyncEntry', { id: entry.id })
    }
}
