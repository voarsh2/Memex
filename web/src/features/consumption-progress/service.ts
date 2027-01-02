import type {
    ConsumptionProgress,
    VideoConsumptionProgress,
    ReadingConsumptionProgress,
    AnyConsumptionProgress,
} from './types'
import type { ConsumptionSession } from '@worldbrain/memex-common/ts/consumption-progress/types'
import { completionToKeep, finishedSession, inSession, startAgain } from '@worldbrain/memex-common/ts/consumption-progress/sessions'
import { mergeReadingProgress, mergeVideoProgress } from '@worldbrain/memex-common/ts/consumption-progress/progress'

export type ProgressRemote = {
    getVideo(params: { resourceKey: string }): Promise<VideoConsumptionProgress | null>
    setVideo(progress: VideoConsumptionProgress): Promise<void>
    getReading(resourceKey: string): Promise<ReadingConsumptionProgress | null>
    saveReading(progress: ReadingConsumptionProgress): Promise<void>
    deleteReading(params: { resourceKey: string }): Promise<void>
    list(): Promise<ConsumptionProgress[]>
    delete(params: { resourceKey: string }): Promise<void>
    /** Where changes made elsewhere can be told of */
    watch?(onChange: () => void): () => void
    listSessions(): Promise<ConsumptionSession[]>
    /** Adds to the history, unless the session is already there */
    addSession(session: ConsumptionSession): Promise<void>
    /** Saves a snapshot as it is, as starting again does */
    restart(progress: AnyConsumptionProgress): Promise<void>
    deviceId?(): string
    isPageKept?(url: string): Promise<boolean>
}

/**
 * Personal consumption state through the existing authenticated server or
 * extension adapter. There is deliberately no independent browser-local
 * history: both surfaces must operate on the same synced personal state.
 */
export class ConsumptionProgressService {
    constructor(private adapter?: ProgressRemote) {}

    private get remote(): ProgressRemote {
        if (!this.adapter) {
            throw new Error('Consumption progress requires a signed-in server or extension connection')
        }
        return this.adapter
    }

    /** Called when progress may have changed. Returns what stops the calls */
    watch(onChange: () => void): () => void {
        return this.adapter?.watch?.(onChange) ?? (() => {})
    }

    isPageKept = async (url: string): Promise<boolean> =>
        (await this.adapter?.isPageKept?.(url)) ?? false

    async getVideo(resourceKey: string): Promise<VideoConsumptionProgress | null> {
        return this.remote.getVideo({ resourceKey })
    }

    saveVideo = async (
        progress: Omit<VideoConsumptionProgress, 'kind'>,
    ): Promise<void> => {
        const previous = await this.getVideo(progress.resourceKey)
        const next = inSession(
            previous,
            mergeVideoProgress(previous, { ...progress, kind: 'video' }),
            this.deviceId,
        )
        await this.remote.setVideo(next)
        await this.addSession(finishedSession(previous, next))
    }

    listSessions = async (): Promise<ConsumptionSession[]> =>
        this.remote.listSessions()

    /** Read or watch again, from the start */
    restart = async (resourceKey: string): Promise<void> => {
        const current: AnyConsumptionProgress | null = resourceKey.startsWith('page:')
            ? await this.getReading(resourceKey)
            : await this.getVideo(resourceKey)
        if (!current) {
            return
        }
        await this.addSession(completionToKeep(current))
        await this.remote.restart(startAgain(current, this.deviceId, Date.now()))
    }

    private get deviceId() {
        return this.adapter?.deviceId?.() ?? null
    }

    private async addSession(session: ConsumptionSession | null) {
        if (session) {
            await this.remote.addSession(session)
        }
    }

    clear = async (resourceKey: string): Promise<void> => {
        if (resourceKey.startsWith('page:')) {
            await this.remote.deleteReading({ resourceKey })
        } else {
            await this.remote.delete({ resourceKey })
        }
    }

    getReading = async (resourceKey: string): Promise<ReadingConsumptionProgress | null> => {
        return this.remote.getReading(resourceKey)
    }

    saveReading = async (progress: ReadingConsumptionProgress): Promise<void> => {
        const previous = await this.getReading(progress.resourceKey)
        const next = inSession(
            previous,
            mergeReadingProgress(previous, progress),
            this.deviceId,
        )
        await this.remote.saveReading(next)
        await this.addSession(finishedSession(previous, next))
    }

    list = async (): Promise<ConsumptionProgress[]> => {
        return this.remote.list()
    }
}

