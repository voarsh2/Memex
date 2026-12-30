import { findOldContent } from './old-content'

const runtime = {
    getURL: (path: string) => 'chrome-extension://memex/' + path,
} as typeof chrome.runtime
const PAGE = 'https://site.com/a'
const CAPTURE = 'https://web.archive.org/web/20240102030405/' + PAGE

describe('findOldContent', () => {
    it('knows a tab showing a stored copy', () => {
        const viewer = runtime.getURL('snapshot.html') + '#id=copy-1'
        expect(findOldContent(viewer, PAGE, runtime)).toEqual({
            copyId: 'copy-1',
        })
    })

    it('knows a capture standing in for the page being saved', () => {
        expect(findOldContent(CAPTURE, PAGE, runtime)).toEqual({
            copyId: null,
        })
    })

    it('takes a live page, or a capture saved as itself, as current', () => {
        expect(findOldContent(PAGE, PAGE, runtime)).toBeNull()
        expect(findOldContent(CAPTURE, CAPTURE, runtime)).toBeNull()
        expect(findOldContent(undefined, PAGE, runtime)).toBeNull()
    })
})
