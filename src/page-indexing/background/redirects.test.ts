import { setupBackgroundIntegrationTest } from 'src/tests/background-integration-tests'

async function setup() {
    const test = await setupBackgroundIntegrationTest()
    const { pages } = test.backgroundModules
    await test.storageManager.collection('pages').createObject({
        url: 'memex.test/old-name',
        fullUrl: 'https://memex.test/old-name',
        fullTitle: 'Saved',
        domain: 'memex.test',
        hostname: 'memex.test',
        text: 'saved words',
    })
    const identify = (url: string) =>
        pages.initContentIdentifier({
            tabId: 1,
            locator: { format: 'html' as any, originalLocation: url },
            fingerprints: [],
        })
    return { pages, identify }
}

const CAPTURE = 'https://web.archive.org/web/20240102030405/'

describe('Web Archive captures of saved pages', () => {
    const SAVED = {
        normalizedUrl: 'memex.test/old-name',
        fullUrl: 'https://memex.test/old-name',
    }

    it('takes a capture as the saved page, also after it moved', async () => {
        const { pages, identify } = await setup()
        expect(await identify(CAPTURE + SAVED.fullUrl)).toEqual(SAVED)
        await pages.recordRedirect(SAVED.fullUrl, 'https://memex.test/new-name')
        expect(await identify(CAPTURE + 'https://memex.test/new-name')).toEqual(
            SAVED,
        )
    })

    it('leaves a capture of a page not saved as itself', async () => {
        const { identify } = await setup()
        const url = CAPTURE + 'https://memex.test/other'
        expect((await identify(url)).fullUrl).toEqual(url)
    })

    it('takes no copy from a capture when the page is annotated', async () => {
        const { pages } = await setup()
        const copied: string[] = []
        pages.options.keepPageVersion = async (_tabId, url) => {
            copied.push(url)
            return undefined
        }
        pages.options.findOldContent = async () => ({ copyId: null })
        await pages.indexPage({
            tabId: 1,
            fullUrl: SAVED.fullUrl,
            visitTime: '$now',
        })
        expect(copied).toEqual([])
    })
})

describe('saved pages which have moved', () => {
    it('knows the page at the address it was redirected to', async () => {
        const { pages, identify } = await setup()
        await pages.recordRedirect(
            'https://memex.test/old-name',
            'https://memex.test/new-name',
        )
        expect(await identify('https://memex.test/new-name')).toEqual({
            normalizedUrl: 'memex.test/old-name',
            fullUrl: 'https://memex.test/old-name',
        })
    })

    it('does not take a sign-in or home page for the saved page', async () => {
        const { pages, identify } = await setup()
        for (const url of [
            'https://memex.test/login?next=old-name',
            'https://memex.test/',
        ]) {
            await pages.recordRedirect('https://memex.test/old-name', url)
            expect((await identify(url)).fullUrl).toEqual(url)
        }
    })
})
