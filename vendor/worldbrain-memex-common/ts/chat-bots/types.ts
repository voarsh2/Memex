import type { AutoPk } from '../storage/types'

export interface RetroSyncQueue<EntryFields> {
    sync(): Promise<void>
    requestSync(entry: RetroSyncQueueEntry<EntryFields>): Promise<void>
    readonly syncIntervalInMs: number
    readonly latestTrackedQueueEntry: RetroSyncQueueEntry<EntryFields> | null
}

export type RetroSyncQueueEntry<EntryFields> = {
    id: AutoPk
    requestTimestamp: number
    lastSyncTimestamp?: number
    lastSyncedMessageId?: string
} & EntryFields

export interface RetroSyncStorage<EntryFields> {
    getAllSyncEntries(): Promise<RetroSyncQueueEntry<EntryFields>[]>
    updateSyncEntry(
        id: AutoPk,
        lastSyncedMessageId: string,
        lastSyncTimestamp: number,
    ): Promise<void>
    deleteSyncEntry(entry: RetroSyncQueueEntry<EntryFields>): Promise<void>
}

export type ChatEvent<EntryFields> = {
    id: AutoPk
    sharedList: AutoPk
    messageId: string
    createdWhen: number
} & EntryFields &
    (
        | { type: 'reply' }
        | {
              type: 'link'
              normalizedPageUrl: string
          }
    )

export type ChatEventAction<
    Relationship extends { [collectionName: string]: AutoPk },
> = {
    id: AutoPk
} & Relationship
