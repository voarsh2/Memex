import { progressTestAdapter } from './service.test-utils'
import { ConsumptionProgressService } from './service'

describe('reading consumption progress', () => {
    it('clamps ratios and retains the furthest reading position', async () => {
        const service = new ConsumptionProgressService(progressTestAdapter())
        await service.saveReading({
            kind: 'reading', resourceKey: 'page:example.com/a', sourceUrl: 'https://example.com/a',
            positionRatio: 0.8, furthestRatio: 0.8, completed: false, updatedAt: 1,
        })
        await service.saveReading({
            kind: 'reading', resourceKey: 'page:example.com/a', sourceUrl: 'https://example.com/a',
            positionRatio: 1.4, furthestRatio: 0.2, completed: true, updatedAt: 2,
        })
        expect(await service.getReading('page:example.com/a')).toMatchObject({
            positionRatio: 1, furthestRatio: 1,
        })
    })
})
