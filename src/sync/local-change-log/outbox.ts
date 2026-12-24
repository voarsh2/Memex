import type Dexie from 'dexie'
import { CHANGE_LOG_TABLE, CHECKPOINT_TABLE } from './storage'
import type { ChangeLogRow } from './middleware'
import type { CentralSyncChange, CentralSyncLocalOutbox } from '../central-sync'

/**
 * Reads the durable change log on behalf of named consumers. Each consumer
 * has its own persisted cursor, which only moves when it acknowledges, so a
 * failed or interrupted push is simply read again.
 */
export class DexieChangeLogOutbox implements CentralSyncLocalOutbox {
    readonly capabilities = { durableLocalOutbox: true as const }

    constructor(private readonly getDexie: () => Dexie) {}

    async getCursor(consumer: string): Promise<number> {
        const row = await this.getDexie().table(CHECKPOINT_TABLE).get(consumer)
        return row?.cursor ?? 0
    }

    /**
     * Returns the next page of changes after the consumer's cursor. Values are
     * read when the page is built, so they are always the record's current
     * state; a record which no longer exists is reported as a deletion.
     */
    async getChanges(consumer: string, limit: number) {
        const dexie = this.getDexie()
        const cursor = await this.getCursor(consumer)
        const rows: ChangeLogRow[] = await dexie
            .table(CHANGE_LOG_TABLE)
            .where(':id')
            .above(cursor)
            .limit(limit + 1)
            .toArray()
        const page = rows.slice(0, limit)

        const changes: CentralSyncChange[] = []
        for (const row of page) {
            const value =
                row.operation === 'put'
                    ? await dexie.table(row.collection).get(row.key)
                    : undefined
            changes.push({
                sequence: row.id!,
                collection: row.collection,
                key: row.key,
                changedWhen: row.changedWhen,
                ...(value === undefined
                    ? { operation: 'delete' }
                    : { operation: 'put', value }),
            })
        }

        return {
            changes,
            cursor: page.length ? page[page.length - 1].id! : cursor,
            hasMore: rows.length > limit,
        }
    }

    /** Idempotent, and never moves a cursor backwards. */
    async acknowledge(consumer: string, cursor: number): Promise<void> {
        const dexie = this.getDexie()
        const checkpoints = dexie.table(CHECKPOINT_TABLE)
        await dexie.transaction('rw', checkpoints, async () => {
            const current = (await checkpoints.get(consumer))?.cursor ?? 0
            if (cursor > current) {
                await checkpoints.put({ consumer, cursor })
            }
        })
    }
}
