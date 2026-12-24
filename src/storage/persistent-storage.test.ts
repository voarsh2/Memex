import expect from 'expect'
import StorageManager from '@worldbrain/storex/ts'
import {
    StorageModule,
    registerModuleMapCollections,
} from '@worldbrain/storex-pattern-modules/ts'
import { DexieStorageBackend } from '@worldbrain/storex-backend-dexie/ts'
import inMemory from '@worldbrain/storex-backend-dexie/ts/in-memory'
import {
    LocalChangeLogSchema,
    CHANGE_LOG_TABLE,
} from 'src/sync/local-change-log/storage'
import { addChangeLogMiddleware } from 'src/sync/local-change-log/middleware'
import { DexieChangeLogOutbox } from 'src/sync/local-change-log/outbox'

class NotesStorage extends StorageModule {
    getConfig() {
        return {
            collections: {
                notes: {
                    version: new Date('2020-01-01'),
                    fields: {
                        url: { type: 'string' as const },
                        body: { type: 'string' as const },
                    },
                    indices: [{ field: 'url', pk: true }],
                },
            },
            operations: {},
        }
    }
}

async function openStorage(
    idbImplementation: ReturnType<typeof inMemory>,
    options: { trackChanges: boolean },
) {
    const storageManager = new StorageManager({
        backend: new DexieStorageBackend({
            dbName: 'memex',
            idbImplementation,
        }),
    })
    registerModuleMapCollections(storageManager.registry, {
        notes: new NotesStorage({ storageManager }),
        ...(options.trackChanges
            ? { changeLog: new LocalChangeLogSchema({ storageManager }) }
            : {}),
    })
    await storageManager.finishInitialization()

    const getDexie = () =>
        (storageManager.backend as DexieStorageBackend).dexieInstance
    if (options.trackChanges) {
        addChangeLogMiddleware(getDexie(), { trackedCollections: ['notes'] })
    }

    return {
        dexie: getDexie(),
        outbox: new DexieChangeLogOutbox(getDexie),
        close: () => getDexie().close(),
        put: (url: string, body: string) =>
            getDexie().table('notes').put({ url, body }),
    }
}

const summarize = (changes: any[]) =>
    changes.map((c) => [c.key, c.operation, c.value?.body])

describe('Durable local change log', () => {
    it('adds the log to an existing database without touching its records', async () => {
        const idb = inMemory()
        const before = await openStorage(idb, { trackChanges: false })
        await before.put('a.com', 'written before the upgrade')
        const oldVersion = before.dexie.verno
        before.close()

        const after = await openStorage(idb, { trackChanges: true })
        expect(await after.dexie.table('notes').get('a.com')).toEqual({
            url: 'a.com',
            body: 'written before the upgrade',
        })
        expect(after.dexie.verno).toBe(oldVersion + 1)
        after.close()
    })

    it('records creates, updates and deletions, keeping the latest per record', async () => {
        const storage = await openStorage(inMemory(), { trackChanges: true })
        await storage.put('a.com', 'one')
        await storage.put('b.com', 'two')
        await storage.put('a.com', 'one, edited')
        await storage.dexie.table('notes').delete('b.com')

        const page = await storage.outbox.getChanges('test', 10)
        expect(summarize(page.changes)).toEqual([
            ['a.com', 'put', 'one, edited'],
            ['b.com', 'delete', undefined],
        ])
        expect(page.hasMore).toBe(false)
        storage.close()
    })

    it('records deletions made by query or by clearing', async () => {
        const storage = await openStorage(inMemory(), { trackChanges: true })
        await storage.put('a.com', 'one')
        await storage.put('b.com', 'two')
        await storage.put('c.com', 'three')
        await storage.dexie
            .table('notes')
            .where('url')
            .equals('a.com')
            .delete()
        await storage.dexie.table('notes').clear()

        const page = await storage.outbox.getChanges('test', 10)
        expect(page.changes.map((c) => c.operation)).toEqual([
            'delete',
            'delete',
            'delete',
        ])
        storage.close()
    })

    it('rolls the log back with the transaction', async () => {
        const storage = await openStorage(inMemory(), { trackChanges: true })
        const notes = storage.dexie.table('notes')
        await expect(
            storage.dexie.transaction('rw', notes, async () => {
                await storage.put('a.com', 'one')
                throw new Error('interrupted')
            }),
        ).rejects.toThrow('interrupted')

        expect(await notes.count()).toBe(0)
        expect(await storage.dexie.table(CHANGE_LOG_TABLE).count()).toBe(0)
        storage.close()
    })

    it('pages through changes and resumes from the cursor after a restart', async () => {
        const idb = inMemory()
        const first = await openStorage(idb, { trackChanges: true })
        for (const url of ['a.com', 'b.com', 'c.com']) {
            await first.put(url, url)
        }
        const page = await first.outbox.getChanges('central', 2)
        expect(page.changes.map((c) => c.key)).toEqual(['a.com', 'b.com'])
        expect(page.hasMore).toBe(true)
        // Not acknowledged yet, so a retry reads the same page
        expect(await first.outbox.getChanges('central', 2)).toEqual(page)

        await first.outbox.acknowledge('central', page.cursor)
        await first.outbox.acknowledge('central', 1)
        first.close()

        const second = await openStorage(idb, { trackChanges: true })
        expect(await second.outbox.getCursor('central')).toBe(page.cursor)
        const rest = await second.outbox.getChanges('central', 2)
        expect(rest.changes.map((c) => c.key)).toEqual(['c.com'])

        // A record changed after being acknowledged is delivered again
        await second.put('a.com', 'again')
        const later = await second.outbox.getChanges('central', 5)
        expect(later.changes.map((c) => c.key)).toEqual(['c.com', 'a.com'])
        second.close()
    })
})
