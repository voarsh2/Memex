import { whilePageKept } from '@worldbrain/memex-common/ts/consumption-progress/sessions'
import { DexieStorageBackend } from '@worldbrain/storex-backend-dexie'
import inMemory from '@worldbrain/storex-backend-dexie/ts/in-memory'
import Storex from '@worldbrain/storex/ts'
import { registerModuleMapCollections } from '@worldbrain/storex-pattern-modules/ts'
import ConsumptionProgressStorage from './storage'
import {
    CONSUMPTION_PROGRESS_COLLECTION,
    READING_CONSUMPTION_PROGRESS_COLLECTION,
} from '@worldbrain/memex-common/ts/consumption-progress/constants'

describe('consumption progress additive Dexie upgrade', () => {
    it('preserves a video row from an old schema and supports reading CRUD/list', async () => {
        const dbName = `consumption-progress-upgrade-${Date.now()}`
        const idbImplementation = inMemory()
        const open = () =>
            new DexieStorageBackend({
                dbName,
                idbImplementation,
                legacyMemexCompatibility: true,
            })
        const backend = open()
        const manager = new Storex({ backend })
        const version = new Date('2026-12-31')
        manager.registry.registerCollections({
            [CONSUMPTION_PROGRESS_COLLECTION]: {
                version,
                fields: {
                    resourceKey: { type: 'string' },
                    kind: { type: 'string' },
                    positionSeconds: { type: 'float' },
                    furthestSeconds: { type: 'float' },
                    durationSeconds: { type: 'float', optional: true },
                    completed: { type: 'boolean' },
                    updatedAt: { type: 'timestamp' },
                },
                indices: [{ field: 'resourceKey', pk: true }],
            },
        } as any)
        await manager.finishInitialization()
        await manager.collection(CONSUMPTION_PROGRESS_COLLECTION).createObject({
            kind: 'video', resourceKey: 'youtube:old-row', positionSeconds: 30,
            furthestSeconds: 40, durationSeconds: 100, completed: false, updatedAt: 123,
        })

        // An updated extension opens the same database with more in its schema
        ;(backend as any).dexie.close()
        const updated = new Storex({ backend: open() })
        const storage = new ConsumptionProgressStorage({ storageManager: updated })
        registerModuleMapCollections(updated.registry, { consumptionProgress: storage })
        await updated.finishInitialization()

        await storage.saveReading({
            kind: 'reading', resourceKey: 'page:example.com/article',
            sourceUrl: 'https://example.com/article', positionRatio: 0.4,
            furthestRatio: 0.6, completed: false, updatedAt: 456,
        })
        expect(await storage.getVideo({ resourceKey: 'youtube:old-row' })).toMatchObject({
            kind: 'video', positionSeconds: 30, furthestSeconds: 40,
        })
        expect(await storage.getReading('page:example.com/article')).toMatchObject({
            kind: 'reading', positionRatio: 0.4, furthestRatio: 0.6,
        })
        expect(await storage.list()).toHaveLength(2)
        // Finished, read again, finished again: two rows of history, and
        // saving more of a finished one adds none
        const end = {
            kind: 'reading' as const, resourceKey: 'page:example.com/article',
            sourceUrl: 'https://example.com/article', positionRatio: 1,
            furthestRatio: 1, completed: true, updatedAt: 789,
        }
        await storage.saveReading(end)
        await storage.saveReading({ ...end, positionRatio: 0.2, completed: false })
        expect(await storage.getReading(end.resourceKey)).toMatchObject({ completed: true })
        expect(await storage.listSessions()).toHaveLength(1)
        const first = await storage.getReading(end.resourceKey)
        await storage.restart({ resourceKey: end.resourceKey })
        expect(await storage.getReading(end.resourceKey)).toMatchObject({
            completed: false, positionRatio: 0, restarted: true,
        })
        // A tab still on the earlier time through cannot finish the new one
        await storage.saveReading({ ...first!, updatedAt: 900 })
        expect(await storage.getReading(end.resourceKey)).toMatchObject({ completed: false })
        await storage.saveReading({ ...end, updatedAt: Date.now() })
        expect(await storage.listSessions()).toHaveLength(2)
        // Deleting a page leaves nothing of it, and touches no other
        await storage.saveReading({ ...end, resourceKey: 'page:memex.cloud/ct/a.pdf', sourceUrl: 'https://example.com/a.pdf' })
        // A page with nothing kept removes nothing
        expect(await storage.removeForPage('other.test/page')).toEqual([])
        expect(await storage.list()).toHaveLength(3)
        await storage.removeForPage('example.com/a.pdf')
        expect(await storage.getReading('page:memex.cloud/ct/a.pdf')).toBeNull()
        expect(await storage.listSessions()).toHaveLength(2)
        await storage.removeForPage('youtube.com/watch?v=old-row')
        expect(await storage.getVideo({ resourceKey: 'youtube:old-row' })).toBeNull()
        expect(await storage.getReading(end.resourceKey)).toBeTruthy()
        await storage.deleteReading({ resourceKey: 'page:example.com/article' })
        expect(await storage.getReading('page:example.com/article')).toBeNull()
        expect(await storage.listSessions()).toHaveLength(0)
    })
})

it('saves nothing for a page deleted while its view is open', async () => {
    let kept = true
    const saved: number[] = []
    const save = whilePageKept<number>(
        async () => kept,
        async (value) => void saved.push(value),
    )
    await save(1)
    kept = false
    await save(2)
    expect(saved).toEqual([1])

    // One never in the library, as in a Space followed, is still recorded
    const followed = whilePageKept<number>(
        async () => false,
        async (value) => void saved.push(value),
    )
    await followed(3)
    expect(saved).toEqual([1, 3])
})
