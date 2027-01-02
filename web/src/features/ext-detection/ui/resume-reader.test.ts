/** @jest-environment jsdom */
import { extDetectionEventHandlers, extDetectionInitialState } from './logic'

describe('existing saved-page reader navigation', () => {
    const setup = (library: object | null = {}) => {
        const goTo = jest.fn()
        const handlers = extDetectionEventHandlers(
            { emitMutation: jest.fn() } as any,
            { services: { library: library ?? undefined, router: { goTo } } } as any,
        )
        const event = {
            urlToOpen: 'https://example.com/article',
            preventOpening: jest.fn(),
            listID: 'all-saved-pages',
            listEntryID: 'existing-entry',
        }
        return { goTo, handlers, event }
    }

    it('Annotate opens the saved reader without an automatic reading resume intent', async () => {
        const { goTo, handlers, event } = setup()
        await handlers.clickPageResult({
            previousState: extDetectionInitialState(), event,
        } as any)
        expect(goTo).toHaveBeenCalledWith(
            'pageView',
            { id: event.listID, entryId: event.listEntryID },
            { query: { noAutoOpen: 'true' } },
        )
    })

    it('Resume uses the same existing route and carries only the explicit restore intent', async () => {
        const { goTo, handlers, event } = setup(null)
        await handlers.clickPageResult({
            previousState: extDetectionInitialState(),
            event: { ...event, resumeReading: true },
        } as any)
        expect(goTo).toHaveBeenCalledWith(
            'pageView',
            { id: event.listID, entryId: event.listEntryID },
            { query: { noAutoOpen: 'true', resumeReading: 'true' } },
        )
    })
})
