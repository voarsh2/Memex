/* eslint-env jest */
import { setupBackgroundIntegrationTest } from 'src/tests/background-integration-tests'

const url = 'memex.test/article'

async function setup() {
    const {
        storageManager,
        backgroundModules,
    } = await setupBackgroundIntegrationTest()
    await storageManager.collection('pages').createObject({
        url,
        fullUrl: 'https://' + url,
        domain: 'memex.test',
        hostname: 'memex.test',
        fullTitle: 'Switching engines',
        text: 'Build a profile of your interests at the Café in Unreal Engine',
    })
    await storageManager
        .collection('visits')
        .createObject({ url, time: 1000 })

    return async (query: string) => {
        const { docs } = await backgroundModules.search.unifiedSearch({
            query,
            fromWhen: 0,
            untilWhen: Date.now(),
            skip: 0,
            limit: 10,
            filterByDomains: [],
            filterByListIds: [],
            matchNotes: true,
            matchPageText: true,
            matchHighlights: true,
            matchPageTitleUrl: true,
        })
        return docs.length
    }
}

describe('search query terms', () => {
    it('ignores words that are never indexed, like stop words', async () => {
        const count = await setup()
        expect(await count('build a')).toBe(1)
        expect(await count('a profile of your interests')).toBe(1)
        expect(await count('build a spaceship')).toBe(0)
        expect(await count('the')).toBe(0)
    })

    it('normalises query words the way page text is', async () => {
        const count = await setup()
        expect(await count('café')).toBe(1)
        expect(await count('interests,')).toBe(1)
    })

    it('matches quoted phrases whatever their capitalisation', async () => {
        const count = await setup()
        expect(await count('"Unreal Engine"')).toBe(1)
        expect(await count('"build a profile"')).toBe(1)
        expect(await count('"Engine Unreal"')).toBe(0)
    })
})
