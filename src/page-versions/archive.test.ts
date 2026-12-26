import {
    embedAssets,
    removeHighlightMarks,
} from '@worldbrain/memex-common/ts/page-versions/archive'

describe('page archives', () => {
    it('shows nothing where a script was', () => {
        const script = { type: 2, tagName: 'script', childNodes: [] }
        const tree = { type: 2, tagName: 'body', childNodes: [script] }
        const shown = embedAssets({ tree, assets: {} } as any)
        expect(shown.childNodes).toEqual([])
    })

    it('leaves Memex highlight elements out, keeping their text', () => {
        const text = (textContent: string) => ({ type: 3, textContent })
        const mark = {
            type: 2,
            tagName: 'hypothesis-highlight',
            attributes: { class: 'hypothesis-highlight' },
            childNodes: [text('marked')],
        }
        const tree = {
            type: 2,
            tagName: 'p',
            attributes: {},
            childNodes: [text('a '), mark],
        }
        removeHighlightMarks(tree)
        expect(tree.childNodes).toEqual([text('a '), text('marked')])
    })
})
