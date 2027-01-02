import {
    consumptionState, createConsumptionFilter, parseConsumptionFilter,
    progressResourceKeyForUrl,
} from './filter'
import type { AnyConsumptionProgress } from './types'

const progress: AnyConsumptionProgress[] = [
    { kind: 'reading', resourceKey: 'page:example.com/article', sourceUrl: 'https://example.com/article',
        positionRatio: 0, furthestRatio: 0.6, completed: false, updatedAt: 1 },
    { kind: 'video', resourceKey: 'youtube:abc123',
        positionSeconds: 30, furthestSeconds: 100, durationSeconds: 100,
        completed: true, updatedAt: 2 },
]

describe('shared consumption filter', () => {
    it('uses the same identity for normalized, short and embedded YouTube URLs', () => {
        for (const url of [
            'youtube.com/watch?v=abc123&t=10s', 'https://m.youtube.com/watch?v=abc123',
            'https://youtu.be/abc123', 'https://www.youtube.com/embed/abc123',
            'https://www.youtube.com/shorts/abc123',
        ]) expect(progressResourceKeyForUrl(url)).toBe('youtube:abc123')
        expect(progressResourceKeyForUrl('https://notyoutube.com/watch?v=abc123'))
            .not.toBe('youtube:abc123')
    })

    it('matches reading even when returned to the top, and keeps missing items not started', () => {
        const matches = createConsumptionFilter('in-progress', progress)
        expect(matches('example.com/article')).toBe(true)
        expect(matches('https://example.com/article')).toBe(true)
        expect(matches('example.com/untouched')).toBe(false)
        expect(createConsumptionFilter('not-started', progress)('example.com/untouched')).toBe(true)
        expect(createConsumptionFilter('completed', progress)('https://youtu.be/abc123')).toBe(true)
        expect(consumptionState(null)).toBe('not-started')
    })

    it('validates external query values rather than treating unknown values as filters', () => {
        expect(parseConsumptionFilter('in-progress')).toBe('in-progress')
        expect(parseConsumptionFilter('all')).toBeUndefined()
        expect(parseConsumptionFilter(['completed'])).toBeUndefined()
    })
})
