import { getBrowserAPIs } from './browser-apis'

describe('getBrowserAPIs', () => {
    it('uses the Firefox WebExtension global when it is available', () => {
        const browserAPIs = { runtime: { id: 'firefox' } }
        const chromeAPIs = { runtime: { id: 'chrome' } }

        expect(getBrowserAPIs(browserAPIs, chromeAPIs)).toBe(browserAPIs)
    })

    it('falls back to the Chromium global when browser is unavailable', () => {
        const chromeAPIs = { runtime: { id: 'chrome' } }

        expect(getBrowserAPIs(undefined, chromeAPIs)).toBe(chromeAPIs)
    })
})
