import { setupBackgroundIntegrationTest } from 'src/tests/background-integration-tests'
import { WatchStorage } from './storage'

async function setup() {
    const { storageManager } = await setupBackgroundIntegrationTest()
    for (const name of ['pricing', 'docs', 'other']) {
        await storageManager.collection('pages').createObject({
            url: `memex.test/${name}`,
            fullUrl: `https://memex.test/${name}`,
            domain: 'memex.test',
            hostname: 'memex.test',
            fullTitle: name,
        })
    }
    await storageManager.collection('customLists').createObject({
        id: 7,
        name: 'Prices',
        searchableName: 'Prices',
        createdAt: new Date(),
    })
    await storageManager.collection('pageListEntries').createObject({
        listId: 7,
        pageUrl: 'memex.test/pricing',
        fullUrl: 'https://memex.test/pricing',
        createdAt: new Date(),
    })
    const copy = (id: string, page: string, at: number, extra = {}) => ({
        id,
        normalizedUrl: `memex.test/${page}`,
        capturedAt: new Date(at),
        title: page,
        ...extra,
    })
    const copies = [
        copy('first', 'docs', 1),
        copy('noted', 'docs', 2, { changeNote: 'A new release' }),
        copy('wanted', 'pricing', 3, { alert: true }),
        copy('gone', 'deleted', 4, { changeNote: 'Page no longer saved' }),
    ]
    const onChange = jest.fn()
    return {
        onChange,
        watches: new WatchStorage({
            storageManager,
            getCopies: async () => copies as any,
            onChange,
        }),
    }
}

describe('watching pages and spaces', () => {
    it('watches a page by itself or through a space', async () => {
        const { watches, onChange } = await setup()
        const url = 'https://memex.test/pricing'
        expect(await watches.watchOf(url)).toBeNull()

        await watches.setWatch({ target: { listId: 7 }, watch: {} })
        expect(await watches.watchOf(url)).toEqual({ lookFor: [] })
        expect(await watches.getWatch({ pageUrl: url })).toBeNull()

        await watches.setWatch({
            target: { pageUrl: url },
            watch: { lookFor: ' a lower price ' },
        })
        // The space still wants any change
        const both = { lookFor: ['a lower price'], anyChange: true }
        expect(await watches.watchOf(url)).toEqual(both)
        expect(Array.from(await watches.watchedPages())).toEqual([
            ['memex.test/pricing', both],
        ])

        await watches.setWatch({ target: { pageUrl: url }, watch: null })
        await watches.setWatch({ target: { listId: 7 }, watch: null })
        expect(await watches.watchOf(url)).toBeNull()
        expect((await watches.watchedPages()).size).toBe(0)
        expect(onChange).toHaveBeenCalledTimes(4)
    })

    it('lists changes to saved pages, newest first', async () => {
        const { watches } = await setup()
        await watches.setWatch({
            target: { pageUrl: 'https://memex.test/pricing' },
            watch: {},
        })
        expect(
            (await watches.listUpdates()).map(
                ({ ref, summary, alert, watched }) => ({
                    ref,
                    summary,
                    alert,
                    watched,
                }),
            ),
        ).toEqual([
            {
                ref: 'wanted',
                summary: "The page's text changed",
                alert: true,
                watched: true,
            },
            {
                ref: 'noted',
                summary: 'A new release',
                alert: false,
                watched: false,
            },
        ])
    })
})
