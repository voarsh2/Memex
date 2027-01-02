import type {
    AnyConsumptionProgress,
    VideoConsumptionProgress,
} from '@worldbrain/memex-common/ts/consumption-progress/types'
import {
    formatVideoTime,
    readingPosition,
} from '@worldbrain/memex-common/ts/consumption-progress/progress'
import type { ReadingConsumptionProgress } from '@worldbrain/memex-common/ts/consumption-progress/types'

/** Stable, compact metadata text rendered outside the embedded player. */
export function getVideoProgressStatus(
    progress: VideoConsumptionProgress,
): string {
    if (progress.completed) {
        return 'Video completed'
    }
    return `Resume from ${formatVideoTime(progress.positionSeconds)}${
        progress.durationSeconds
            ? ` of ${formatVideoTime(progress.durationSeconds)}`
            : ''
    }`
}

export function getReadingProgressStatus(
    progress: ReadingConsumptionProgress,
): string {
    if (progress.completed) {
        return 'Reading completed'
    }
    return `Reading position · ${readingPosition(progress)}`
}

/** Once loaded, the persisted collection is authoritative for cleared items. */
export function selectConsumptionProgressForDisplay(
    storedProgress: readonly AnyConsumptionProgress[] | undefined,
    liveProgress: VideoConsumptionProgress | null | undefined,
    resourceKey: string,
): AnyConsumptionProgress | undefined {
    if (storedProgress === undefined) {
        return liveProgress?.resourceKey === resourceKey
            ? liveProgress
            : undefined
    }
    const stored = storedProgress.find(
        (progress) => progress.resourceKey === resourceKey,
    )
    if (!stored) {
        return undefined
    }
    if (
        stored.kind === 'video' &&
        liveProgress?.resourceKey === resourceKey &&
        // What the player loaded, until something newer has been saved
        liveProgress.updatedAt >= stored.updatedAt
    ) {
        return liveProgress
    }
    return stored
}
