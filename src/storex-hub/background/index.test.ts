import { StorexHubBackground } from './index'
import { normalizeUrl } from '@worldbrain/memex-common/ts/url-utils/normalize'

describe('StorexHub local page and visit behavior', () => {
    it('records a completed navigation through the supplied page-indexing path', async () => {
        const updatedListeners: Array<
            (tabId: number, changeInfo: any, tab: any) => void
        > = []
        const historyListeners: Array<
            (details: { tabId: number; url: string }) => void
        > = []
        const indexPageStub = jest.fn(async () => {})
        const addVisit = jest.fn(async () => {})

        const hub = new StorexHubBackground({
            indexPage: jest.fn(async () => ({ fullUrl: '' })),
            indexPageStub,
            addVisit,
            addBookmark: jest.fn(async () => {}),
            addTags: jest.fn(async () => {}),
            addToLists: jest.fn(async () => {}),
            browserAPIs: {
                tabs: {
                    onUpdated: {
                        addListener: (listener) =>
                            updatedListeners.push(listener),
                    },
                },
                webNavigation: {
                    onHistoryStateUpdated: {
                        addListener: (listener) =>
                            historyListeners.push(listener),
                    },
                },
                storage: {
                    local: {
                        get: jest.fn(async () => ({
                            'should-index-visits': true,
                        })),
                    },
                },
            } as any,
        })

        await hub.setup()
        await hub.indexPage({ url: 'https://example.com/activate' })
        addVisit.mockClear()

        updatedListeners[0](
            7,
            {
                status: 'complete',
                url: 'https://example.com/article#section',
            },
            { url: 'https://example.com/article#section' },
        )
        await new Promise((resolve) => setImmediate(resolve))

        expect(indexPageStub).toHaveBeenCalledWith({
            fullUrl: 'https://example.com/article#section',
            visitTime: expect.any(Number),
        })
        expect(addVisit).not.toHaveBeenCalled()

        historyListeners[0]({
            tabId: 7,
            url: 'https://example.com/article?page=2',
        })
        await new Promise((resolve) => setImmediate(resolve))

        expect(indexPageStub).toHaveBeenCalledTimes(2)
        expect(normalizeUrl('https://example.com/article?page=2')).toEqual(
            normalizeUrl('https://example.com/article?page=2'),
        )
    })

    it('does not create a duplicate visit in the explicit indexPage path', async () => {
        const indexPage = jest.fn(async () => ({ fullUrl: '' }))
        const addVisit = jest.fn(async () => {})

        const hub = new StorexHubBackground({
            indexPage,
            indexPageStub: jest.fn(async () => {}),
            addVisit,
            addBookmark: jest.fn(async () => {}),
            addTags: jest.fn(async () => {}),
            addToLists: jest.fn(async () => {}),
            browserAPIs: {
                tabs: { onUpdated: { addListener: jest.fn() } },
                webNavigation: {
                    onHistoryStateUpdated: { addListener: jest.fn() },
                },
                storage: {
                    local: {
                        get: jest.fn(async () => ({
                            'should-index-visits': true,
                        })),
                    },
                },
            } as any,
        })

        await hub.setup()
        await hub.indexPage({ url: 'https://example.com/article' })

        expect(indexPage).toHaveBeenCalledWith({
            fullUrl: 'https://example.com/article',
        })
        expect(addVisit).toHaveBeenCalledWith({
            fullUrl: 'https://example.com/article',
            normalizedUrl: normalizeUrl('https://example.com/article'),
            time: expect.any(Number),
        })
    })

    it('only commits navigation dedupe after a successful retry', async () => {
        const indexPageStub = jest
            .fn()
            .mockRejectedValueOnce(new Error('temporary'))
            .mockResolvedValue(undefined)
        const listeners: Array<
            (tabId: number, changeInfo: any, tab: any) => void
        > = []

        const hub = new StorexHubBackground({
            indexPage: jest.fn(async () => ({ fullUrl: '' })),
            indexPageStub,
            addVisit: jest.fn(async () => {}),
            addBookmark: jest.fn(async () => {}),
            addTags: jest.fn(async () => {}),
            addToLists: jest.fn(async () => {}),
            browserAPIs: {
                tabs: {
                    onUpdated: {
                        addListener: (listener) => listeners.push(listener),
                    },
                },
                webNavigation: {
                    onHistoryStateUpdated: { addListener: jest.fn() },
                },
                storage: {
                    local: {
                        get: jest.fn(async () => ({
                            'should-index-visits': true,
                        })),
                    },
                },
            } as any,
        })
        await hub.setup()
        await hub.indexPage({ url: 'https://example.com/activate' })

        listeners[0](
            1,
            { status: 'complete', url: 'https://example.com/article' },
            { url: 'https://example.com/article' },
        )
        await new Promise((resolve) => setTimeout(resolve, 80))
        listeners[0](
            1,
            { status: 'complete', url: 'https://example.com/article' },
            { url: 'https://example.com/article' },
        )
        await new Promise((resolve) => setImmediate(resolve))

        expect(indexPageStub).toHaveBeenCalledTimes(2)
    })

    it('does not activate navigation listeners when visits are disabled', async () => {
        const addListener = jest.fn()
        const hub = new StorexHubBackground({
            indexPage: jest.fn(async () => ({ fullUrl: '' })),
            indexPageStub: jest.fn(async () => {}),
            addVisit: jest.fn(async () => {}),
            addBookmark: jest.fn(async () => {}),
            addTags: jest.fn(async () => {}),
            addToLists: jest.fn(async () => {}),
            browserAPIs: {
                tabs: { onUpdated: { addListener } },
                webNavigation: {
                    onHistoryStateUpdated: { addListener },
                },
                storage: {
                    local: {
                        get: jest.fn(async () => ({
                            'should-index-visits': false,
                        })),
                    },
                },
            } as any,
        })

        await hub.setup()
        await hub.indexPage({ url: 'https://example.com/activate' })

        expect(addListener).not.toHaveBeenCalled()
    })
})
