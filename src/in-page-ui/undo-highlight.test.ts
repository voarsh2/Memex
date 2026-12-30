import { setupUndoHighlight } from './undo-highlight'

const URL = 'https://site.com/a'

function setupTest(entries: Array<{ id: string; url: string }>) {
    let keydown: (event: object) => Promise<void>
    let history: any[] = entries
    const deleted: string[] = []
    setupUndoHighlight({
        document: {
            addEventListener: (_type, listener) => (keydown = listener),
        } as any,
        getHistory: () => history,
        setHistory: (next) => (history = next),
        getPageUrl: () => URL,
        deleteAnnotation: async (id) => void deleted.push(id),
    })
    const press = (target: object = {}, defaultPrevented = false) =>
        keydown({
            key: 'z',
            ctrlKey: true,
            defaultPrevented,
            composedPath: () => [target],
        })

    return { press, getHistory: () => history, deleted }
}

describe('undoing a highlight', () => {
    it('takes back the newest one first', async () => {
        const { press, deleted } = setupTest([
            { id: 'b', url: URL },
            { id: 'a', url: URL },
        ])
        await press()
        await press()
        await press()
        expect(deleted).toEqual(['b', 'a'])
    })

    it('leaves typing, also in Memex UI, to the browser', async () => {
        const { press, deleted } = setupTest([{ id: 'a', url: URL }])
        await press({ isContentEditable: true })
        await press({ id: 'memex-sidebar-container' })
        expect(deleted).toEqual([])
    })

    it('forgets the history of another page', async () => {
        const { press, getHistory, deleted } = setupTest([
            { id: 'a', url: 'https://site.com/other' },
        ])
        await press()
        expect(deleted).toEqual([])
        expect(getHistory()).toEqual([])
    })

    it('leaves a key the page has handled', async () => {
        const { press, deleted } = setupTest([{ id: 'a', url: URL }])
        await press({}, true)
        expect(deleted).toEqual([])
    })
})
