import { normalizeUrl } from '@worldbrain/memex-common/ts/url-utils/normalize'

// Saved pages are kept under the normalized URL, which is normalized again to
// delete or look them up
describe('normalizing a URL a second time', () => {
    it.each([
        'file:///C:/Users/x/My%20Doc.pdf',
        'file:///home/x/notes.html',
        'https://dovecotstudios.com/whats-on/',
        'https://www.youtube.com/watch?v=abc123&t=40s',
    ])('leaves %s as it was', (url) => {
        const once = normalizeUrl(url)
        expect(normalizeUrl(once)).toBe(once)
    })
})
