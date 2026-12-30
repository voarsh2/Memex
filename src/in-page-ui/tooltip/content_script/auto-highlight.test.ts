import { setupAutoHighlighter, AUTO_HIGHLIGHT_DELAY_MS } from './auto-highlight'

function setupTest(options: { enabled?: boolean; selected?: boolean } = {}) {
    const listeners: { [type: string]: (event?: any) => void } = {}
    const createHighlight = jest.fn(async () => {})
    setupAutoHighlighter({
        document: {
            addEventListener: (type, listener) => (listeners[type] = listener),
            removeEventListener: () => {},
        } as any,
        isEnabled: async () => options.enabled ?? true,
        hasHighlightableSelection: () => options.selected ?? true,
        createHighlight,
    })
    const mouse = (type: string, target: object = {}, detail = 1) =>
        listeners[type]({ button: 0, detail, composedPath: () => [target] })
    const select = (target?: object) => {
        mouse('mousedown', target)
        listeners.selectionchange()
        mouse('mouseup', target)
    }
    const wait = () =>
        jest.advanceTimersByTimeAsync(AUTO_HIGHLIGHT_DELAY_MS + 1)

    return { createHighlight, mouse, select, wait, listeners }
}

describe('auto-highlighter', () => {
    beforeEach(() => jest.useFakeTimers())
    afterEach(() => jest.useRealTimers())

    it('highlights a new selection once', async () => {
        const { createHighlight, select, mouse, wait } = setupTest()
        select()
        await wait()
        mouse('mousedown')
        mouse('mouseup')
        await wait()
        expect(createHighlight).toHaveBeenCalledTimes(1)
    })

    it('makes one highlight from a double then triple click', async () => {
        const { createHighlight, mouse, listeners, wait } = setupTest()
        for (const detail of [2, 3]) {
            mouse('mousedown', {}, detail)
            listeners.selectionchange()
            mouse('mouseup', {}, detail)
        }
        await wait()
        expect(createHighlight).toHaveBeenCalledTimes(1)
    })

    it('does nothing when turned off or nothing is selected', async () => {
        for (const options of [{ enabled: false }, { selected: false }]) {
            const { createHighlight, select, wait } = setupTest(options)
            select()
            await wait()
            expect(createHighlight).not.toHaveBeenCalled()
        }
    })

    it('ignores form fields and Memex UI', async () => {
        const { createHighlight, select, wait } = setupTest()
        select({ nodeName: 'TEXTAREA' })
        select({ id: 'memex-sidebar-container' })
        await wait()
        expect(createHighlight).not.toHaveBeenCalled()
    })
})
