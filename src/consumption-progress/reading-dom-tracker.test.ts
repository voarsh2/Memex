import { ReadingDomTracker } from '@worldbrain/memex-common/ts/consumption-progress/reading-dom-tracker'

describe('reading continuation lifecycle', () => {
    beforeEach(() => jest.useFakeTimers())
    afterEach(() => jest.useRealTimers())

    function setup(previous: any = null) {
        const listeners = new Map<string, Set<(event: any) => void>>()
        const doc: any = {
            visibilityState: 'visible',
            addEventListener: (name, fn) => {
                if (!listeners.has(name)) listeners.set(name, new Set())
                listeners.get(name)!.add(fn)
            },
            removeEventListener: (name, fn) => listeners.get(name)?.delete(fn),
            scrollingElement: { scrollTop: 0, scrollHeight: 2000, clientHeight: 1000 },
        }
        doc.defaultView = { parent: { document: doc } }
        let stored = previous
        const getReading = jest.fn(async () => stored)
        const saveReading = jest.fn(async progress => { stored = progress })
        const tracker = new ReadingDomTracker({
            sourceUrl: 'https://example.com/article',
            document: doc,
            store: { getReading, saveReading },
        })
        const fire = (name, event = {}) => listeners.get(name)?.forEach(fn => fn(event))
        return { tracker, saveReading, doc, fire, clear: () => { stored = null } }
    }

    it('does not turn opening or programmatic scrolling into reading', async () => {
        const { tracker, fire, saveReading, doc } = setup()
        await tracker.start()
        doc.scrollingElement.scrollTop = 500
        fire('scroll')
        jest.advanceTimersByTime(6000)
        await tracker.stop()
        expect(saveReading).not.toHaveBeenCalled()
    })

    it('requires deliberate scrolling and visible dwell; stores furthest separately', async () => {
        const { tracker, fire, saveReading, doc } = setup({
            positionRatio: 0.8, furthestRatio: 0.8, completed: false,
        })
        await tracker.start()
        fire('wheel')
        doc.scrollingElement.scrollTop = 400
        fire('scroll')
        jest.advanceTimersByTime(1999)
        expect(saveReading).not.toHaveBeenCalled()
        jest.advanceTimersByTime(1)
        await Promise.resolve()
        await tracker.stop()
        expect(saveReading).toHaveBeenCalledWith(expect.objectContaining({
            kind: 'reading', positionRatio: 0.4, furthestRatio: 0.8, completed: false,
        }))
    })

    it('restores on request without creating fresh consumption', async () => {
        const { tracker, fire, saveReading, doc } = setup({
            positionRatio: 0.6, furthestRatio: 0.8, completed: false,
        })
        await tracker.start()
        tracker.resume()
        expect(doc.scrollingElement.scrollTop).toBe(600)
        fire('scroll')
        jest.advanceTimersByTime(4000)
        await tracker.stop()
        expect(saveReading).not.toHaveBeenCalled()
    })

    it('restarts the dwell on every scroll, rather than saving while still moving', async () => {
        const { tracker, fire, saveReading, doc } = setup()
        await tracker.start()
        fire('wheel')
        doc.scrollingElement.scrollTop = 300
        fire('scroll')
        jest.advanceTimersByTime(1800)
        doc.scrollingElement.scrollTop = 500
        fire('scroll')
        jest.advanceTimersByTime(1999)
        expect(saveReading).not.toHaveBeenCalled()
        jest.advanceTimersByTime(1)
        await Promise.resolve()
        await tracker.stop()
        expect(saveReading).toHaveBeenCalledWith(expect.objectContaining({ positionRatio: 0.5 }))
    })

    it('cancels a pending dwell when hidden or stopped', async () => {
        const { tracker, fire, saveReading, doc } = setup()
        await tracker.start()
        fire('wheel')
        doc.scrollingElement.scrollTop = 980
        fire('scroll')
        doc.visibilityState = 'hidden'
        fire('visibilitychange')
        jest.advanceTimersByTime(4000)
        await tracker.stop()
        expect(saveReading).not.toHaveBeenCalled()
    })

    it('marks reaching the end after dwell as read, and keeps it read when scrolling back', async () => {
        const { tracker, fire, saveReading, doc } = setup()
        await tracker.start()
        fire('wheel')
        doc.scrollingElement.scrollTop = 1000
        fire('scroll')
        jest.advanceTimersByTime(2000)
        await Promise.resolve()
        expect(saveReading).toHaveBeenLastCalledWith(expect.objectContaining({
            positionRatio: 1, furthestRatio: 1, completed: true,
        }))
        fire('wheel')
        doc.scrollingElement.scrollTop = 400
        fire('scroll')
        jest.advanceTimersByTime(2000)
        await tracker.stop()
        expect(saveReading).toHaveBeenLastCalledWith(expect.objectContaining({
            positionRatio: 0.4, furthestRatio: 1, completed: true,
        }))
    })

    it('does not attach listeners after stop during async load', async () => {
        let resolve!: (value: any) => void
        const doc = { addEventListener: jest.fn() } as any
        const tracker = new ReadingDomTracker({
            sourceUrl: 'https://example.com',
            document: doc,
            store: { getReading: () => new Promise(r => resolve = r), saveReading: jest.fn() },
        })
        const pending = tracker.start()
        await tracker.stop()
        resolve(null)
        expect(await pending).toBe(false)
        expect(doc.addEventListener).not.toHaveBeenCalled()
    })

    it('reports failed initialization and allows retry without replacing the tracker', async () => {
        const doc: any = {
            addEventListener: jest.fn(),
            removeEventListener: jest.fn(),
            visibilityState: 'visible',
        }
        doc.defaultView = { parent: { document: doc } }
        const getReading = jest.fn()
            .mockRejectedValueOnce(new Error('disconnected'))
            .mockResolvedValueOnce(null)
        const tracker = new ReadingDomTracker({
            sourceUrl: 'https://example.com',
            document: doc,
            store: { getReading, saveReading: jest.fn() },
        })
        expect(await tracker.start()).toBe(false)
        expect(doc.addEventListener).not.toHaveBeenCalled()
        expect(await tracker.start()).toBe(true)
        expect(doc.addEventListener).toHaveBeenCalled()
        await tracker.stop()
    })

    it('suppresses a late save callback after stopping', async () => {
        const listeners = new Map<string, (event: any) => void>()
        const doc: any = {
            visibilityState: 'visible',
            addEventListener: (name, fn) => listeners.set(name, fn),
            removeEventListener: jest.fn(),
            scrollingElement: { scrollTop: 600, scrollHeight: 2000, clientHeight: 1000 },
        }
        doc.defaultView = { parent: { document: doc } }
        let finish!: () => void
        const saveReading = jest.fn(() => new Promise<void>(r => { finish = r }))
        const onSaved = jest.fn()
        const tracker = new ReadingDomTracker({
            sourceUrl: 'https://example.com',
            document: doc,
            store: { getReading: jest.fn().mockResolvedValue(null), saveReading },
            onSaved,
        })
        await tracker.start()
        listeners.get('wheel')!({})
        listeners.get('scroll')!({})
        jest.advanceTimersByTime(2000)
        await Promise.resolve()
        expect(saveReading).toHaveBeenCalledTimes(1)
        const stopping = tracker.stop()
        finish()
        await stopping
        expect(onSaved).not.toHaveBeenCalled()
    })

    it('does not resurrect cleared history from an already-open document', async () => {
        const { tracker, fire, saveReading, doc, clear } = setup({
            positionRatio: 0.6, furthestRatio: 0.8, completed: false,
        })
        await tracker.start()
        clear()
        fire('wheel')
        doc.scrollingElement.scrollTop = 700
        fire('scroll')
        jest.advanceTimersByTime(2000)
        await tracker.stop()
        expect(saveReading).not.toHaveBeenCalled()
    })

    it('does not call a PDF read for jumping to its last page', async () => {
        const { doc, fire } = setup()
        let pageNumber = 10
        let stored: any = null
        const saveReading = jest.fn(async (progress) => {
            stored = progress
        })
        const tracker = new ReadingDomTracker({
            sourceUrl: 'https://example.com/paper.pdf',
            resourceUrl: 'https://memex.cloud/ct/abc.pdf',
            document: doc,
            getPage: () => ({ pageNumber, pageCount: 10 }),
            store: { getReading: async () => stored, saveReading },
        })
        await tracker.start()
        const scrollToEnd = async () => {
            fire('wheel')
            doc.scrollingElement.scrollTop = 1000
            fire('scroll')
            jest.advanceTimersByTime(2000)
            for (let i = 0; i < 5; i++) await Promise.resolve()
        }
        jest.advanceTimersByTime(2000)
        await scrollToEnd()
        // Still there after another dwell: now it was read into from the end
        await scrollToEnd()
        await tracker.stop()
        expect(saveReading.mock.calls.map(([p]: any) => p.completed)).toEqual([
            false,
            true,
        ])
        expect(saveReading).toHaveBeenLastCalledWith(
            expect.objectContaining({
                resourceKey: 'page:memex.cloud/ct/abc.pdf',
                pageNumber,
                pageCount: 10,
            }),
        )
    })
})
