import { ConsumptionProgressBackground } from './background'

describe('consumption-progress background RPC contract', () => {
    it('exposes plain, uniquely named functions for the flat background registry', async () => {
        // Checking adapter registration does not require opening IndexedDB.
        const background = new ConsumptionProgressBackground({storageManager: {} as any})
        expect(Object.values(background.remoteFunctions).every(fn => typeof fn === 'function')).toBe(true)
        expect(Object.keys(background.remoteFunctions)).toEqual([
            'getVideoConsumptionProgress', 'setVideoConsumptionProgress', 'deleteConsumptionProgress',
            'getReadingConsumptionProgress', 'setReadingConsumptionProgress',
            'deleteReadingConsumptionProgress', 'listConsumptionProgress',
            'listConsumptionSessions', 'restartConsumptionProgress',
            'isPageKept',
        ])
    })
})
