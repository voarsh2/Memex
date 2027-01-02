import type {
    ReadingConsumptionProgress,
    VideoConsumptionProgress,
} from '@worldbrain/memex-common/ts/consumption-progress/types'
import {
    getReadingProgressStatus,
    selectConsumptionProgressForDisplay,
    getVideoProgressStatus,
} from './consumption-progress-status'
const progress = (
    overrides: Partial<VideoConsumptionProgress> = {},
): VideoConsumptionProgress => ({
    kind: 'video',
    resourceKey: 'youtube:abc',
    positionSeconds: 95,
    furthestSeconds: 95,
    durationSeconds: 300,
    completed: false,
    updatedAt: 1,
    ...overrides,
})

const readingProgress = (
    overrides: Partial<ReadingConsumptionProgress> = {},
): ReadingConsumptionProgress => ({
    kind: 'reading',
    resourceKey: 'page:https://example.com/article',
    sourceUrl: 'https://example.com/article',
    positionRatio: 0.47,
    furthestRatio: 0.6,
    completed: false,
    updatedAt: 1,
    ...overrides,
})

describe('getVideoProgressStatus', () => {
    it('formats a resume position and duration for stable metadata outside the player', () => {
        expect(getVideoProgressStatus(progress())).toBe('Resume from 1:35 of 5:00')
    })

    it('shows completion instead of a resume action label', () => {
        expect(
            getVideoProgressStatus(
                progress({ completed: true, positionSeconds: 300 }),
            ),
        ).toBe('Video completed')
    })
})

describe('getReadingProgressStatus', () => {
    it('shows a compact position percentage', () => {
        expect(getReadingProgressStatus(readingProgress())).toBe(
            'Reading position · 47%',
        )
    })

    it('shows completion instead of a percentage when completed', () => {
        expect(
            getReadingProgressStatus(
                readingProgress({ completed: true, positionRatio: 1 }),
            ),
        ).toBe('Reading completed')
    })
})

describe('selectConsumptionProgressForDisplay', () => {
    it('hides stale live metadata once the authoritative collection confirms clear', () => {
        expect(
            selectConsumptionProgressForDisplay([], progress(), 'youtube:abc'),
        ).toBeUndefined()
    })

    it('keeps progress visible when clear failed and the record remains', () => {
        expect(
            selectConsumptionProgressForDisplay(
                [progress()],
                progress({ positionSeconds: 120 }),
                'youtube:abc',
            )?.positionSeconds,
        ).toBe(120)
    })

    it('does not hold on to what the player loaded once newer progress is saved', () => {
        const watched = progress({ completed: true, updatedAt: 2 })
        expect(
            selectConsumptionProgressForDisplay([watched], progress({ positionSeconds: 0 }), 'youtube:abc'),
        ).toEqual(watched)
    })

    it('uses live progress while the persisted collection has not loaded yet', () => {
        expect(
            selectConsumptionProgressForDisplay(undefined, progress(), 'youtube:abc'),
        ).toEqual(progress())
    })

    it('returns matching reading progress from the loaded collection', () => {
        const reading = readingProgress()
        expect(
            selectConsumptionProgressForDisplay(
                [reading],
                progress(),
                reading.resourceKey,
            ),
        ).toEqual(reading)
    })

    it('does not use a video live fallback for a different resource', () => {
        expect(
            selectConsumptionProgressForDisplay(
                undefined,
                progress(),
                'youtube:other',
            ),
        ).toBeUndefined()
    })
})
