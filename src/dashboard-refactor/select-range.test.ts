import { selectRange } from './select-range'

describe('shift-click selection range', () => {
    const groups = [
        ['a', 'b', 'c', 'd'],
        ['e', 'f'],
    ]

    it('includes both ends, in either direction', () => {
        expect(selectRange(groups, 'b', 'd')).toEqual(['b', 'c', 'd'])
        expect(selectRange(groups, 'd', 'b')).toEqual(['b', 'c', 'd'])
    })

    it('selects only the target without a usable anchor', () => {
        expect(selectRange(groups, null, 'c')).toEqual(['c'])
        expect(selectRange(groups, 'a', 'f')).toEqual(['f'])
    })

    it('selects nothing for a target which is not shown', () => {
        expect(selectRange(groups, 'a', 'z')).toEqual([])
    })
})
