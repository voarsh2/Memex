import { YoutubeProgressTracker } from '@worldbrain/memex-common/ts/consumption-progress/youtube-tracker'

const progress = { resourceKey: 'youtube:test', kind: 'video' as const, positionSeconds: 4, furthestSeconds: 12, durationSeconds: 60, completed: false, updatedAt: 1 }
function setup(getVideo = jest.fn().mockResolvedValue(progress)) {
    let time = 0, state = -1
    const player = {
        getCurrentTime: () => time, getDuration: () => 60,
        getPlayerState: () => state, cueVideoById: jest.fn(),
        getVideoUrl: () => 'https://www.youtube.com/watch?v=test',
    }
    const saveVideo = jest.fn().mockResolvedValue(undefined)
    const tracker = new YoutubeProgressTracker({resourceKey: progress.resourceKey, player, store: {getVideo, saveVideo}})
    return { tracker, player, saveVideo, move: (t: number, s: number) => { time = t; state = s } }
}
describe('YouTube consumption lifecycle', () => {
    it('resumes short positions and does not overwrite history before playback', async () => {
        const {tracker, player, saveVideo} = setup()
        await tracker.start()
        expect(player.cueVideoById).toHaveBeenCalledWith({videoId: 'test', startSeconds: 4})
        await tracker.save(true)
        await tracker.stop()
        expect(saveVideo).not.toHaveBeenCalled()
    })
    it('saves a typed record after playback and preserves furthest when seeking backwards', async () => {
        const {tracker, saveVideo, move} = setup()
        await tracker.start()
        move(6, 1)
        await tracker.save()
        move(3, 2)
        await tracker.save(true)
        expect(saveVideo).toHaveBeenLastCalledWith(expect.objectContaining({kind: 'video', positionSeconds: 3, furthestSeconds: 12}))
        await tracker.stop()
    })
    it('does not take a read of an earlier save for news', async () => {
        const getVideo = jest.fn().mockResolvedValue(progress)
        const {tracker, player, move} = setup(getVideo)
        await tracker.start()
        move(6, 1)
        await tracker.save()
        move(6, 2)
        // What the store still says while that save is on its way
        getVideo.mockResolvedValue({ ...progress, positionSeconds: 13, updatedAt: 2 })
        await tracker.refresh()
        expect(player.cueVideoById).toHaveBeenCalledTimes(1)
        getVideo.mockResolvedValue({ ...progress, positionSeconds: 20, updatedAt: Date.now() + 1000 })
        await tracker.refresh()
        expect(player.cueVideoById).toHaveBeenLastCalledWith({videoId: 'test', startSeconds: 20})
        await tracker.stop()
    })
    it('takes up a session started elsewhere rather than saving over it', async () => {
        const finished = { ...progress, completed: true }
        const getVideo = jest.fn().mockResolvedValue(finished)
        const {tracker, saveVideo, move} = setup(getVideo)
        await tracker.start()
        move(30, 1)
        await tracker.save()
        saveVideo.mockClear()
        // Watch again, before this player's next save
        const restarted = { ...progress, positionSeconds: 0, furthestSeconds: 0, restarted: true, sessionId: 'again', sessionStartedAt: Date.now() + 1000, updatedAt: Date.now() + 1000 }
        getVideo.mockResolvedValue(restarted)
        move(59, 2)
        await tracker.save(true)
        // Where the old viewing was is no part of the new one
        await tracker.save(true)
        expect(saveVideo).not.toHaveBeenCalled()
        move(2, 1)
        await tracker.save()
        expect(saveVideo).toHaveBeenCalledWith(expect.objectContaining({sessionId: 'again', positionSeconds: 2, completed: false}))
        await tracker.stop()
    })
    it('takes up a new session even after saving once more to the old one', async () => {
        const finished = { ...progress, completed: true, sessionId: 'before' }
        const getVideo = jest.fn().mockResolvedValue(finished)
        const {tracker, saveVideo, move} = setup(getVideo)
        await tracker.start()
        move(59, 1)
        await tracker.save()
        // The restart lands, dated before the save just made
        getVideo.mockResolvedValue({ ...progress, positionSeconds: 0, furthestSeconds: 0, restarted: true, sessionId: 'again', sessionStartedAt: 2, updatedAt: 2 })
        await tracker.save()
        move(2, 1)
        await tracker.save()
        expect(saveVideo).toHaveBeenLastCalledWith(expect.objectContaining({sessionId: 'again', positionSeconds: 2, completed: false}))
        await tracker.stop()
    })
    it('does not start a timer or seek if unmounted during history load', async () => {
        let resolve!: (value: any) => void
        const {tracker, player} = setup(jest.fn(() => new Promise(r => resolve = r)))
        const starting = tracker.start()
        await tracker.stop()
        resolve(progress)
        await starting
        expect(player.cueVideoById).not.toHaveBeenCalled()
    })
    it('does not recreate history cleared while the player was open, including on stop', async () => {
        const getVideo = jest.fn().mockResolvedValue(progress)
        const {tracker, saveVideo, move} = setup(getVideo)
        await tracker.start()
        getVideo.mockResolvedValue(null)
        move(6, 1)
        await tracker.save()
        await tracker.stop()
        expect(saveVideo).not.toHaveBeenCalled()
    })
    it('discards queued saves without a final save and drains a write already in flight', async () => {
        const { tracker, saveVideo, move } = setup()
        let finish!: () => void
        const pending = new Promise<void>(resolve => finish = resolve)
        saveVideo.mockImplementation(() => pending)
        await tracker.start()
        move(6, 1)
        const first = tracker.save(true)
        // Allow the first save to enter the store before starting cancellation.
        for (let i = 0; i < 10 && !saveVideo.mock.calls.length; i++) await Promise.resolve()
        expect(saveVideo).toHaveBeenCalledTimes(1)
        const queued = tracker.save(true)
        let discarded = false
        const discarding = tracker.discard().then(() => { discarded = true })
        await Promise.resolve()
        expect(discarded).toBe(false)
        finish()
        await Promise.all([first, queued, discarding])
        await tracker.save(true)
        await tracker.stop()
        expect(saveVideo).toHaveBeenCalledTimes(1)
        expect(discarded).toBe(true)
    })
})
