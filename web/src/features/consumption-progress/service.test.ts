import { progressTestAdapter } from './service.test-utils'
import { ConsumptionProgressService } from './service'

describe('ConsumptionProgressService', () => {
    it('stores typed video progress independently from page records', async () => {
        const service = new ConsumptionProgressService(
            progressTestAdapter(),
        )

        await service.saveVideo({
            resourceKey: 'youtube:abc',
            positionSeconds: 30,
            furthestSeconds: 30,
            durationSeconds: 100,
            completed: false,
            updatedAt: 123,
        })

        await expect(service.getVideo('youtube:abc')).resolves.toEqual({
            kind: 'video',
            resourceKey: 'youtube:abc',
            positionSeconds: 30,
            furthestSeconds: 30,
            durationSeconds: 100,
            completed: false,
            updatedAt: 123,
        })
    })

    it('preserves the furthest position when resuming backwards', async () => {
        const service = new ConsumptionProgressService(
            progressTestAdapter(),
        )

        await service.saveVideo({
            resourceKey: 'youtube:abc',
            positionSeconds: 90,
            furthestSeconds: 90,
            durationSeconds: 100,
            completed: false,
            updatedAt: 1,
        })
        await service.saveVideo({
            resourceKey: 'youtube:abc',
            positionSeconds: 40,
            furthestSeconds: 40,
            durationSeconds: 100,
            completed: false,
            updatedAt: 2,
        })

        await expect(service.getVideo('youtube:abc')).resolves.toMatchObject({
            positionSeconds: 40,
            furthestSeconds: 90,
        })
    })

    it('clears only personal progress through the shared adapter', async () => {
        const service = new ConsumptionProgressService(progressTestAdapter())
        await service.saveVideo({
            resourceKey: 'youtube:clear', positionSeconds: 30, furthestSeconds: 30,
            durationSeconds: 100, completed: false, updatedAt: 1,
        })
        await service.clear('youtube:clear')
        expect(await service.list()).toEqual([])
        expect(await service.getVideo('youtube:clear')).toBeNull()
    })

    it('does not silently create isolated local history without a connection', async () => {
        const service = new ConsumptionProgressService()
        await expect(service.list()).rejects.toThrow('requires a signed-in')
    })
})

