/* eslint-env jest */
import { setupBackgroundIntegrationTest } from 'src/tests/background-integration-tests'
import pagePipeline from '@worldbrain/memex-common/ts/page-indexing/pipeline'

const url = 'https://memex.test/article'

// What the indexer passes on after reading an open tab
const read = (title: string, fullText: string) =>
    pagePipeline({ pageDoc: { url, content: { title, fullText } } })

describe('PageStorage.updatePage', () => {
    it('makes new text and titles searchable', async () => {
        const {
            storageManager,
            backgroundModules,
        } = await setupBackgroundIntegrationTest()
        const { storage } = backgroundModules.pages
        const getPage = () =>
            storageManager
                .collection('pages')
                .findObject<any>({ url: 'memex.test/article' })

        // Stored without any text, as pages saved by the broken build are
        await storageManager.collection('pages').createObject({
            ...(await read('Original heading', '')),
        })
        await storage.updatePage(
            await read('Original heading', 'quick brown fox'),
            await getPage(),
        )
        expect((await getPage()).terms).toEqual(['quick', 'brown', 'fox'])

        // Terms already there are kept alongside the new ones
        await storage.updatePage(
            await read('Revised heading', 'lazy dog'),
            await getPage(),
        )
        const updated = await getPage()
        expect(updated.terms.sort()).toEqual(
            ['quick', 'brown', 'fox', 'lazy', 'dog'].sort(),
        )
        expect(updated.titleTerms.sort()).toEqual(
            ['original', 'heading', 'revised'].sort(),
        )
    })
})
