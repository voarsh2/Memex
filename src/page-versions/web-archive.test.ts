import { originalOfArchived, webArchiveUrl } from './web-archive'

describe('webArchiveUrl', () => {
    it('asks for the capture nearest to when the page was saved', () => {
        const saved = Date.UTC(2024, 0, 2, 3, 4, 5)
        expect(webArchiveUrl('https://site.com/a?q=1', saved)).toBe(
            'https://web.archive.org/web/20240102030405/https://site.com/a?q=1',
        )
        expect(webArchiveUrl('http://site.com/paper.pdf')).toBe(
            'https://web.archive.org/web/http://site.com/paper.pdf',
        )
    })

    it('tells the archive nothing of private addresses', () => {
        for (const url of [
            'http://localhost/x',
            'http://192.168.1.2/x',
            'http://[::1]/x',
            'http://printer.local/',
            'file:///C:/notes.html',
            'https://user:secret@site.com/',
            'https://site.com/x?access_token=abc',
            'https://site.com/x?sig=abc',
            'https://site.com/x?sessionid=abc',
            'https://site.com/x?X-Amz-Signature=abc',
        ]) {
            expect(webArchiveUrl(url)).toBeNull()
        }
    })
})

describe('originalOfArchived', () => {
    it('finds the address a capture is of', () => {
        const capture = 'https://web.archive.org/web/20240102030405'
        expect(originalOfArchived(capture + '/https://site.com/a?q=1#b')).toBe(
            'https://site.com/a?q=1#b',
        )
        expect(originalOfArchived(capture + 'if_/site.com/a')).toBe(
            'http://site.com/a',
        )
        expect(originalOfArchived('https://web.archive.org/')).toBeNull()
        expect(originalOfArchived('https://site.com/a')).toBeNull()
    })
})
