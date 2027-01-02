/**
 * Synced continuation snapshots, one for each item. `updatedAt` is the last
 * progress write, not a session start, finish, or visit. The history of what
 * was finished is kept apart, as `ConsumptionSession`s.
 */
export interface SessionFields {
    /** One read or watch through, until "again" is asked for */
    sessionId?: string | null
    /** Null where it was under way before this was recorded */
    sessionStartedAt?: number | null
    sessionDeviceId?: string | null
    /** Started again, so under way though still at the beginning */
    restarted?: boolean | null
}

/** One time something was read or watched to the end */
export interface ConsumptionSession {
    id: string
    resourceKey: string
    kind: 'video' | 'reading'
    startedAt: number | null
    /** Null for a completion from before finish times were kept */
    finishedAt: number | null
    deviceId: string | null
}

export interface VideoConsumptionProgress extends SessionFields {
    kind: 'video'
    resourceKey: string
    positionSeconds: number
    furthestSeconds: number
    durationSeconds: number | null
    /** Sticky: rewinding does not make it unwatched */
    completed: boolean
    /** Last progress saved; not an exact "last watched" timestamp. */
    updatedAt: number
}

export interface ReadingConsumptionProgress extends SessionFields {
    kind: 'reading'
    resourceKey: string
    sourceUrl: string
    /** Last scroll location, not a measurement of text coverage. */
    positionRatio: number
    furthestRatio: number
    /** Sticky end-reached state until history is explicitly cleared. */
    completed: boolean
    /** PDFs only: the page in view, and how many there are. */
    pageNumber?: number | null
    pageCount?: number | null
    /** Last progress saved; not an exact "last read" timestamp. */
    updatedAt: number
}

export type AnyConsumptionProgress =
    | VideoConsumptionProgress
    | ReadingConsumptionProgress

export interface ConsumptionProgressStore {
    getVideo(params: {
        resourceKey: string
    }): Promise<VideoConsumptionProgress | null>
    setVideo(progress: VideoConsumptionProgress): Promise<void>
    delete(params: { resourceKey: string }): Promise<void>
    getReading(resourceKey: string): Promise<ReadingConsumptionProgress | null>
    saveReading(progress: ReadingConsumptionProgress): Promise<void>
    list(): Promise<AnyConsumptionProgress[]>
}

