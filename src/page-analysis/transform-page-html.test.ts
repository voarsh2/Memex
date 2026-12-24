import { transformPageHTML } from './transform-page-html'
import extractTerms from '@worldbrain/memex-stemmer/ts'

const textOf = (html: string) => transformPageHTML({ html }).text

describe('transformPageHTML', () => {
    // The content script sends `document.body.innerHTML`, not a whole document
    it('keeps the text of a body fragment', () => {
        expect(
            textOf('<article><h1>Title</h1><p>The quick fox</p></article>'),
        ).toBe('Title The quick fox')
        expect(textOf('<div>one</div><div>two</div>')).toBe('one two')
        expect(textOf('plain <em>words</em>')).toBe('plain words')
    })

    it('keeps words searchable across blocks, but whole across inline tags', () => {
        const terms = extractTerms(
            textOf(
                '<ul><li>alpha</li><li>bravo</li></ul>charlie<br>del<b>ta</b>',
            ),
        )
        expect([...terms]).toEqual(['alpha', 'bravo', 'charlie', 'delta'])
    })

    it('reads a whole document without its head or scripts', () => {
        expect(
            textOf(
                '<!doctype html><html><head><title>T</title></head><body><p>body words</p><script>ignored()</script></body></html>',
            ),
        ).toBe('body words')
    })
})
