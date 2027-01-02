export type {
    ConsumptionProgressStore,
    VideoConsumptionProgress,
    ReadingConsumptionProgress,
    AnyConsumptionProgress,
    ConsumptionSession,
} from '@worldbrain/memex-common/ts/consumption-progress/types'
import type {
    AnyConsumptionProgress,
    ConsumptionSession,
    ReadingConsumptionProgress,
    VideoConsumptionProgress,
} from '@worldbrain/memex-common/ts/consumption-progress/types'

// The background RPC registry is flat, so domain-specific names are required.
export interface ConsumptionProgressInterface<Role extends 'provider' | 'caller'> {
    getVideoConsumptionProgress(params: {resourceKey: string}): Promise<VideoConsumptionProgress | null>
    setVideoConsumptionProgress(progress: VideoConsumptionProgress): Promise<void>
    deleteConsumptionProgress(params: {resourceKey: string}): Promise<void>
    getReadingConsumptionProgress(params: {resourceKey: string}): Promise<ReadingConsumptionProgress | null>
    setReadingConsumptionProgress(progress: ReadingConsumptionProgress): Promise<void>
    deleteReadingConsumptionProgress(params: {resourceKey: string}): Promise<void>
    listConsumptionSessions(): Promise<ConsumptionSession[]>
    /** Read or watch again, from the start, keeping the history */
    restartConsumptionProgress(params: {resourceKey: string}): Promise<void>
    listConsumptionProgress(): Promise<AnyConsumptionProgress[]>
    /** Whether the page is still in the library */
    isPageKept(params: {url: string}): Promise<boolean>
}
