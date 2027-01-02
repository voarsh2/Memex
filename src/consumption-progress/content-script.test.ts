/** @jest-environment jsdom */
import { setupSavedPageReading } from './content-script'
import { bookmarks, consumptionProgress } from 'src/util/remote-functions-background'
import { runInBackground } from 'src/util/webextensionRPC'
import { readingResourceKey } from '@worldbrain/memex-common/ts/consumption-progress/progress'

jest.mock('src/util/remote-functions-background', () => ({
    bookmarks: { pageHasBookmark: jest.fn() },
    consumptionProgress: {
        getReadingConsumptionProgress: jest.fn(),
        setReadingConsumptionProgress: jest.fn(),
    },
}))
jest.mock('src/util/webextensionRPC', () => ({ runInBackground: jest.fn() }))

const history = {
    kind: 'reading' as const,
    resourceKey: readingResourceKey('http://localhost/article'),
    sourceUrl: 'http://localhost/article',
    positionRatio: 0.6,
    furthestRatio: 0.7,
    completed: false,
    updatedAt: 1,
}
const flush = async () => {
    for (let i = 0; i < 15; i++) await Promise.resolve()
}
const intent = () => document.dispatchEvent(new Event('wheel'))
const host = () => document.getElementById('memex-reading-progress')

describe('saved-page reading initialization', () => {
    beforeEach(() => {
        jest.useFakeTimers()
        window.history.replaceState(null, '', '/article')
        jest.mocked(bookmarks.pageHasBookmark).mockReset().mockResolvedValue(true)
        jest.mocked(consumptionProgress.getReadingConsumptionProgress)
            .mockReset().mockResolvedValue(history)
        jest.mocked(runInBackground).mockReturnValue({
            fetchPageLists: jest.fn().mockResolvedValue([]),
        } as any)
        jest.spyOn(console, 'warn').mockImplementation(() => {})
    })
    afterEach(async () => {
        window.dispatchEvent(new Event('pagehide'))
        // Consume the one-shot BFCache listener without starting another session.
        window.dispatchEvent(new Event('pageshow'))
        await flush()
        host()?.remove()
        jest.restoreAllMocks()
        jest.useRealTimers()
    })

    it('defers a throttled check after saving, showing existing history without another gesture', async () => {
        jest.mocked(bookmarks.pageHasBookmark).mockResolvedValue(false)
        setupSavedPageReading()
        jest.advanceTimersByTime(2000)
        await flush()
        expect(host()).toBeNull()
        jest.mocked(bookmarks.pageHasBookmark).mockResolvedValue(true)
        intent()
        jest.advanceTimersByTime(4999)
        await flush()
        expect(host()).toBeNull()
        jest.advanceTimersByTime(1)
        await flush()
        expect(host()?.shadowRoot?.textContent).toContain('Resume reading')
        expect(consumptionProgress.setReadingConsumptionProgress).not.toHaveBeenCalled()
    })

    it('retries a failed history load after a throttled gesture', async () => {
        jest.mocked(consumptionProgress.getReadingConsumptionProgress)
            .mockRejectedValueOnce(new Error('background waking'))
        setupSavedPageReading()
        jest.advanceTimersByTime(2000)
        await flush()
        expect(host()).toBeNull()
        intent()
        jest.advanceTimersByTime(5000)
        await flush()
        expect(host()).not.toBeNull()
        expect(consumptionProgress.getReadingConsumptionProgress).toHaveBeenCalledTimes(2)
    })

    it('does not recreate UI from a late history load after pagehide', async () => {
        let resolve!: (value: typeof history) => void
        jest.mocked(consumptionProgress.getReadingConsumptionProgress)
            .mockReturnValueOnce(new Promise(r => { resolve = r }))
        setupSavedPageReading()
        jest.advanceTimersByTime(2000)
        await flush()
        window.dispatchEvent(new Event('pagehide'))
        resolve(history)
        await flush()
        expect(host()).toBeNull()
    })

    it('keeps UI for fragment navigation, and starts over for another article', async () => {
        jest.mocked(consumptionProgress.getReadingConsumptionProgress)
            .mockImplementation(async ({ resourceKey }) =>
                resourceKey === history.resourceKey ? history : null)
        setupSavedPageReading()
        jest.advanceTimersByTime(2000)
        await flush()
        expect(readingResourceKey(location.href + '#section')).toBe(readingResourceKey(location.href))
        window.history.replaceState(null, '', '/article#section')
        intent()
        expect(host()).not.toBeNull()
        window.history.replaceState(null, '', '/different')
        intent()
        expect(host()).toBeNull()
        jest.advanceTimersByTime(2000)
        await flush()
        expect(host()).toBeNull()
        expect(consumptionProgress.getReadingConsumptionProgress)
            .toHaveBeenLastCalledWith({
                resourceKey: readingResourceKey('http://localhost/different'),
            })
    })

    it('reattaches on a persisted BFCache restore', async () => {
        setupSavedPageReading()
        jest.advanceTimersByTime(2000)
        await flush()
        window.dispatchEvent(new Event('pagehide'))
        expect(host()).toBeNull()
        const event = new Event('pageshow')
        Object.defineProperty(event, 'persisted', { value: true })
        window.dispatchEvent(event)
        jest.advanceTimersByTime(2000)
        await flush()
        expect(host()).not.toBeNull()
    })
})
