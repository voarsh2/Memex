import {
    mergeReadingProgress,
    pdfContentUrl,
    readingPosition,
    readingResourceKey,
} from './progress'

describe('reading progress domain', () => {
    it('uses the shared URL normalizer for page keys', () => {
        expect(readingResourceKey('https://example.com/article')).toBe(
            'page:example.com/article',
        )
    })

    it('bounds position and preserves the maximum furthest ratio', () => {
        const progress = mergeReadingProgress(
            {
                kind: 'reading', resourceKey: 'page:x', sourceUrl: 'https://x',
                positionRatio: 0.3, furthestRatio: 0.7, completed: false, updatedAt: 1,
            },
            {
                kind: 'reading', resourceKey: 'page:x', sourceUrl: 'https://x',
                positionRatio: 1.2, furthestRatio: 0.2, completed: true, updatedAt: 2,
            },
        )
        expect(progress.positionRatio).toBe(1)
        expect(progress.furthestRatio).toBe(1)
    })

    it('does not undo Read when a later device writes an earlier position', () => {
        const base = {
            kind: 'reading' as const, resourceKey: 'page:x', sourceUrl: 'https://x',
            positionRatio: 1, furthestRatio: 1, completed: true, updatedAt: 1,
        }
        expect(mergeReadingProgress(base, {
            ...base, positionRatio: 0.4, furthestRatio: 0.4,
            completed: false, updatedAt: 2,
        })).toEqual({
            ...base, positionRatio: 0.4, updatedAt: 2,
        })
    })
})

describe('PDF reading progress', () => {
    const own = 'https://memex.cloud/ct/abc.pdf'
    const read = (more: object) => ({
        kind: 'reading' as const,
        resourceKey: readingResourceKey(own),
        sourceUrl: own,
        positionRatio: 0.5,
        furthestRatio: 0.5,
        completed: false,
        updatedAt: 1,
        ...more,
    })

    it('is told apart by fingerprint, and labelled by page', () => {
        expect(pdfContentUrl({ fingerprints: ['abc', null] })).toBe(own)
        expect(readingPosition(read({ pageNumber: 3, pageCount: 10 }))).toBe(
            'Page 3 of 10',
        )
        expect(readingPosition(read({}))).toBe('50%')
    })

    it('keeps the address a web-saved PDF is listed under', () => {
        const web = read({ sourceUrl: 'https://example.com/paper.pdf' })
        expect(mergeReadingProgress(web, read({})).sourceUrl).toBe(
            web.sourceUrl,
        )
        expect(mergeReadingProgress(read({}), web).sourceUrl).toBe(
            web.sourceUrl,
        )
    })

    it('does not store numbers which are not', () => {
        const merged = mergeReadingProgress(
            null,
            read({ positionRatio: NaN, furthestRatio: Infinity }),
        )
        expect([merged.positionRatio, merged.furthestRatio]).toEqual([0, 0])
    })
})
