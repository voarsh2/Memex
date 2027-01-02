import { YoutubeProgressTracker } from '@worldbrain/memex-common/ts/consumption-progress/youtube-tracker'
import {
    formatVideoTime,
    youtubeResourceKey,
} from '@worldbrain/memex-common/ts/consumption-progress/progress'
import {
    completionCount,
    timesLabel,
} from '@worldbrain/memex-common/ts/consumption-progress/sessions'
import type { VideoConsumptionProgress } from '@worldbrain/memex-common/ts/consumption-progress/types'
import { extractIdFromUrl } from '@worldbrain/memex-common/ts/utils/youtube-url'
import { consumptionProgress } from 'src/util/remote-functions-background'
import { onProgressChange } from './changes'
import { createProgressButton } from './progress-button'

/** A position this early is not yet worth losing a further one over */
const STARTED_OVER_SECONDS = 30

const video = () =>
    document.querySelector<HTMLVideoElement>('video.html5-main-video') ??
    document.querySelector('video')
const adShowing = () => !!document.querySelector('.ad-showing')

/**
 * What is watched of a saved video on YouTube's own page, which moves between
 * videos without loading anew
 */
export function setupSavedVideoWatching(
    isSaved: (url: string) => Promise<boolean>,
) {
    let stopCurrent: (() => void) | undefined
    let currentId: string | null = null
    let starting = false
    let resumeRequested = false
    let resume: (() => void) | undefined

    const watch = async () => {
        const url = location.href
        const videoId = extractIdFromUrl(url)
        if (videoId !== currentId) {
            stopCurrent?.()
        }
        if (!videoId || currentId === videoId || starting || !video()) {
            return
        }
        starting = true
        try {
            if (
                !(await isSaved(url)) ||
                extractIdFromUrl(location.href) !== videoId
            ) {
                return
            }
            currentId = videoId
            stopCurrent = start(url, videoId)
        } catch (error) {
            console.warn('Could not track this video', error)
        } finally {
            starting = false
        }
    }

    const start = (url: string, videoId: string) => {
        const resourceKey = youtubeResourceKey(videoId)
        let finished = false
        const button = createProgressButton(() => {
            if (finished) void watchAgain().catch(console.error)
            else resume?.()
        })
        const showFinished = async (progress: VideoConsumptionProgress) => {
            finished = true
            const sessions = await consumptionProgress.listConsumptionSessions()
            if (!finished || currentId !== videoId) return
            button.show(
                `✓ Watched${timesLabel(completionCount(sessions, progress))} · Watch again`,
                'Start again from the beginning, keeping that it was watched',
            )
        }
        const watchAgain = async () => {
            const element = video()
            // Nothing of the old viewing may be saved over the new one
            await tracker.discard()
            element?.pause()
            try {
                await consumptionProgress.restartConsumptionProgress({
                    resourceKey,
                })
                finished = false
                button.hide()
                if (element) element.currentTime = 0
            } finally {
                // Unless the page has moved on meanwhile
                if (currentId === videoId) await tracker.start()
            }
            await element?.play()
        }
        let latest: VideoConsumptionProgress | null = null
        // What the page's player last said of this video: by the time it has
        // moved on, or while it shows an ad, it says something else
        let position = 0
        let duration = 0
        /** Where Resume goes: what was saved before this visit played */
        let offered = 0
        const showsThisVideo = () =>
            extractIdFromUrl(location.href) === videoId && !adShowing()
        const sample = () => {
            const element = video()
            if (element && showsThisVideo() && element.duration > 0) {
                position = element.currentTime
                duration = element.duration
            }
        }
        const tracker = new YoutubeProgressTracker({
            resourceKey,
            player: {
                getCurrentTime: () => (sample(), position),
                getDuration: () => (sample(), duration),
                getVideoUrl: () => url,
                // The page is left where it is until Resume is asked for
                cueVideoById: () => {},
                getPlayerState: () => {
                    const element = video()
                    return element &&
                        showsThisVideo() &&
                        !element.paused &&
                        !element.ended
                        ? 1
                        : 2
                },
            },
            store: {
                getVideo: async (key) =>
                    (latest =
                        await consumptionProgress.getVideoConsumptionProgress({
                            resourceKey: key,
                        })),
                // YouTube plays on arrival: a glance must not lose the place
                saveVideo: async (progress) => {
                    if (
                        progress.positionSeconds >=
                            Math.min(offered, STARTED_OVER_SECONDS) &&
                        // Not once the page is deleted
                        (await isSaved(url))
                    ) {
                        await consumptionProgress.setVideoConsumptionProgress(
                            progress,
                        )
                        if (progress.completed && !finished) {
                            await showFinished(progress)
                        }
                    }
                },
            },
            onLoaded: (progress) => {
                if (!progress && latest?.completed) {
                    void showFinished(latest).catch(console.error)
                    offered = 0
                    return
                }
                finished = false
                offered = progress?.positionSeconds ?? 0
                if (!offered) {
                    button.hide()
                    return
                }
                button.show(
                    `Resume watching · ${formatVideoTime(offered)}`,
                    'Return to where you had watched to',
                )
                if (resumeRequested) {
                    resumeRequested = false
                    resume?.()
                }
            },
        })
        resume = () => {
            const element = video()
            if (element && offered) {
                element.currentTime = offered
                void element.play().catch(() => {})
            }
        }
        const onPlayback = () => {
            void tracker.save().catch(console.error)
        }
        const onPause = () => {
            sample()
            void tracker.save(true).catch(console.error)
        }
        document.addEventListener('playing', onPlayback, true)
        document.addEventListener('timeupdate', sample, true)
        document.addEventListener('pause', onPause, true)
        const stopListening = onProgressChange((keys) => {
            if (keys.includes(resourceKey)) {
                void tracker.refresh()
            }
        })
        void tracker.start().catch(console.error)
        return () => {
            document.removeEventListener('playing', onPlayback, true)
            document.removeEventListener('timeupdate', sample, true)
            document.removeEventListener('pause', onPause, true)
            stopListening()
            button.hide()
            resume = undefined
            stopCurrent = undefined
            currentId = null
            void tracker.stop().catch(console.error)
        }
    }

    // Before the player loads the next video
    document.addEventListener('yt-navigate-start', () => stopCurrent?.())
    document.addEventListener('yt-navigate-finish', () => void watch())
    // Also for one saved while it was being watched
    document.addEventListener('playing', () => void watch(), true)
    window.addEventListener('pagehide', () => stopCurrent?.())
    window.addEventListener('pageshow', () => void watch())
    setTimeout(() => void watch(), 2000)

    return {
        requestResume: () => {
            resumeRequested = true
            if (resume) resume()
            void watch()
        },
    }
}
