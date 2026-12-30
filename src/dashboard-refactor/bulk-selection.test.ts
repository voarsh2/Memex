import { makeSingleDeviceUILogicTestFactory } from 'src/tests/ui-logic-tests'
import { setupTest } from './logic.test.util'
import { getInitialPageResultState } from './search-results/util'

describe('Dashboard shift-click selection', () => {
    const it = makeSingleDeviceUILogicTestFactory()

    it('selects from the last ticked page to the shift-clicked one', async ({
        device,
    }) => {
        // The harness expects these, which the node test environment lacks
        Object.assign(globalThis, {
            window: globalThis,
            location: new URL('https://memex.test/'),
            history: { replaceState: () => {} },
        })
        const { searchResults } = await setupTest(device)
        // As search results hold them: listed by result ID, not page ID
        const pageIds = ['a.com', 'b.com', 'c.com', 'd.com']
        const resultIds = pageIds.map((id) => `0-${id}`)
        searchResults.processMutation({
            searchResults: {
                results: {
                    $set: {
                        [-1]: {
                            day: -1,
                            pages: {
                                allIds: resultIds,
                                byId: Object.fromEntries(
                                    pageIds.map((id, i) => [
                                        resultIds[i],
                                        getInitialPageResultState(
                                            id,
                                            resultIds[i],
                                            [],
                                            false,
                                        ),
                                    ]),
                                ),
                            },
                        },
                    },
                },
            },
        })

        await searchResults.processEvent('bulkSelectItems', {
            item: { url: 'b.com', title: 'b', type: 'page' },
            remove: false,
        })
        await searchResults.processEvent('shiftSelectItems', {
            itemId: 'd.com',
            type: 'pages',
        })

        expect(Object.keys(searchResults.state.bulkSelectedUrls)).toEqual([
            'b.com',
            'c.com',
            'd.com',
        ])

        await searchResults.processEvent('clearBulkSelection', null)
        await searchResults.processEvent('shiftSelectItems', {
            itemId: 'b.com',
            type: 'pages',
        })
        expect(Object.keys(searchResults.state.bulkSelectedUrls)).toEqual([
            'b.com',
        ])
    })
})
