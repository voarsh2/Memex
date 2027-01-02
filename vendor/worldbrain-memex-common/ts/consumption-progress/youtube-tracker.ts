import type { VideoConsumptionProgress } from './types'
import { isVideoCompleted, mergeVideoProgress } from './progress'
import { extractIdFromUrl } from '../utils/youtube-url'

export interface YoutubeProgressPlayer {
    getCurrentTime(): number
    getDuration(): number
    getVideoUrl(): string
    cueVideoById(video: { videoId: string; startSeconds: number }): void
    getPlayerState?(): number
}

export interface YoutubeProgressStore {
    getVideo(resourceKey: string): Promise<VideoConsumptionProgress | null>
    saveVideo(
        progress: VideoConsumptionProgress,
    ): Promise<void>
}

export class YoutubeProgressTracker {
    private timer?: ReturnType<typeof setInterval>
    private previous: VideoConsumptionProgress | null = null
    private lastSavedAt = 0
    private lastSavedPosition = -1
    private started = false
    private initialized = false
    private played = false
    private generation = 0
    private cleared = false
    private writes: Promise<void> = Promise.resolve()

    constructor(
        private options: {
            resourceKey: string
            player: YoutubeProgressPlayer
            store: YoutubeProgressStore
            onLoaded?: (progress: VideoConsumptionProgress | null) => void
        },
    ) {}

    async start() {
        if (this.started) {
            return
        }
        this.started = true
        this.cleared = false
        const generation = ++this.generation
        this.previous = await this.options.store.getVideo(
            this.options.resourceKey,
        )
        if (!this.started || generation !== this.generation) return
        const progress =
            this.previous && !this.previous.completed
                ? this.previous
                : null
        this.options.onLoaded?.(progress)
        if (progress && progress.positionSeconds > 0) {
            // Seeking an unstarted YouTube player can start playback. Cue
            // the saved position instead, leaving playback to the user.
            this.options.player.cueVideoById({
                videoId: extractIdFromUrl(this.options.player.getVideoUrl()),
                startSeconds: progress.positionSeconds,
            })
        }
        this.initialized = true
        this.startSaving()
    }

    private startSaving() {
        this.timer ??= setInterval(
            () => void this.save().catch(console.error),
            5000,
        )
    }

    /** Its progress was changed elsewhere: by another tab, or by sync */
    async refresh() {
        const { player, store, resourceKey, onLoaded } = this.options
        // What is playing here, or about to (buffering), is the newest there is
        if (!this.initialized || [1, 3].includes(player.getPlayerState?.()!)) return
        const generation = this.generation
        const stored = await store.getVideo(resourceKey)
        if (generation !== this.generation) return
        // Nothing newer than what is held here: word of an earlier save can
        // be read before this player's latest one has landed
        if (stored && stored.updatedAt <= (this.previous?.updatedAt ?? 0)) return
        if (
            stored?.positionSeconds === this.previous?.positionSeconds &&
            stored?.completed === this.previous?.completed
        ) {
            return
        }
        this.previous = stored
        this.cleared = !stored
        this.played = false
        onLoaded?.(stored && !stored.completed ? stored : null)
        if (stored) {
            this.startSaving()
        }
        if (stored && !stored.completed) {
            player.cueVideoById({
                videoId: extractIdFromUrl(player.getVideoUrl()),
                startSeconds: stored.positionSeconds,
            })
        }
    }

    save(force = false): Promise<void> {
        const generation = this.generation
        const write = this.writes.then(() => this.saveProgress(force, generation))
        // Preserve the caller's rejection, while allowing later saves to run.
        this.writes = write.catch(() => {})
        return write
    }

    private async saveProgress(force: boolean, generation: number) {
        if (!this.initialized || this.cleared || generation !== this.generation) return
        const state = this.options.player.getPlayerState?.()
        if (state === 1) this.played = true
        // Readiness, cueing and buffering are not viewing activity. In
        // particular, they must not replace the saved position with zero.
        if (!this.played) return
        if (!force && this.options.player.getPlayerState) {
            // YouTube's PLAYING state. Paused players are saved by stop() and
            // state-change handlers, but should not repeatedly write 0/paused.
            if (this.options.player.getPlayerState() !== 1) {
                return
            }
        }
        const existing = this.previous
            ? await this.options.store.getVideo(this.options.resourceKey)
            : null
        if (!this.initialized || generation !== this.generation) return
        if (this.previous && !existing) {
            this.cleared = true
            this.previous = null
            this.options.onLoaded?.(null)
            if (this.timer) clearInterval(this.timer)
            this.timer = undefined
            return
        }
        // Started again elsewhere since this player last saved: where this
        // one is belongs to the session before, until it next plays
        if (
            this.previous &&
            existing?.restarted &&
            existing.sessionId !== this.previous.sessionId
        ) {
            this.previous = existing
            this.played = false
            this.options.onLoaded?.(existing)
            return
        }
        const positionSeconds = Math.max(
            0,
            this.options.player.getCurrentTime(),
        )
        const durationSeconds =
            Math.max(0, this.options.player.getDuration()) || null
        const next = mergeVideoProgress(this.previous, {
            resourceKey: this.options.resourceKey,
            kind: 'video',
            positionSeconds,
            furthestSeconds: positionSeconds,
            durationSeconds,
            completed: isVideoCompleted(positionSeconds, durationSeconds),
            updatedAt: Date.now(),
        })
        if (
            !force &&
            positionSeconds === this.lastSavedPosition &&
            next.updatedAt - this.lastSavedAt < 5000
        ) {
            return
        }
        this.lastSavedAt = next.updatedAt
        this.lastSavedPosition = positionSeconds
        this.previous = next
        await this.options.store.saveVideo(next)
    }

    async stop() {
        if (this.timer) {
            clearInterval(this.timer)
            this.timer = undefined
        }
        if (this.started) {
            await this.save(true)
        }
        this.started = false
        this.initialized = false
        this.generation++
    }

    /** Cancel this session and drain its writes before deleting progress. */
    async discard() {
        // TODO(consumption-sync-clear): this orders writes in this tracker only.
        // A concurrent remote device can still race a clear; stronger guarantees
        // need shared deletion/session-generation semantics in the sync protocol.
        if (this.timer) clearInterval(this.timer)
        this.timer = undefined
        this.started = false
        this.initialized = false
        this.generation++
        await this.writes
    }
}
