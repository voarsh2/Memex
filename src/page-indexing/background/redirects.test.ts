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
