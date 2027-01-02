/**
 * Personal progress through a resource.
 *
 * This is intentionally separate from saved content, annotations, comments,
 * and page metadata. It is mutable user state with an independent lifecycle.
 */
export type {
    VideoConsumptionProgress,
    ReadingConsumptionProgress,
    AnyConsumptionProgress,
} from '@worldbrain/memex-common/ts/consumption-progress/types'
export type ConsumptionProgress = import('@worldbrain/memex-common/ts/consumption-progress/types').AnyConsumptionProgress

