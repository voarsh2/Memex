import {
    shouldShowConsumptionResults,
    shouldShowSearchControls,
} from './consumption-results'

describe('consumption-filtered result visibility', () => {
    it('keeps the ordinary list hidden until the filtered request succeeds', () => {
        expect(shouldShowConsumptionResults('in-progress', 'pristine')).toBe(false)
        expect(shouldShowConsumptionResults('in-progress', 'running')).toBe(false)
        expect(shouldShowConsumptionResults('in-progress', 'error')).toBe(false)
        expect(shouldShowConsumptionResults('in-progress', 'success', 'running')).toBe(false)
        expect(shouldShowConsumptionResults('in-progress', 'success', 'error')).toBe(false)
        expect(shouldShowConsumptionResults('in-progress', 'success')).toBe(true)
    })

    it('does not gate ordinary unfiltered results', () => {
        expect(shouldShowConsumptionResults(undefined, 'pristine')).toBe(true)
    })

    it('keeps controls visible when a filtered Space has no matching entries', () => {
        expect(shouldShowSearchControls(true, 0)).toBe(true)
        expect(shouldShowSearchControls(false, 0)).toBe(false)
        expect(shouldShowSearchControls(false, 2)).toBe(true)
    })
})
