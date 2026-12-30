import { judgePageChange, worthCopying } from './page-change'

const change = {
    title: 'Upgrading',
    before: 'Menu\nRun the command\n12 comments',
    after: 'Menu\nDo not run the command\n12 comments',
}

describe('Judging a page change', () => {
    it('does not ask when lines have only moved or been re-spaced', async () => {
        const ask = jest.fn()
        expect(
            await judgePageChange(ask, {
                title: 'Upgrading',
                before: 'one\ntwo  words\n\nthree',
                after: 'three\none\n  two words ',
            }),
        ).toBeNull()
        expect(ask).not.toHaveBeenCalled()
    })

    it('sends only the changed lines, and reads a fenced answer', async () => {
        const ask = jest.fn(
            async (_messages: any[]) =>
                '```json\n{"matters": true, "summary": "Now says not to"}\n```',
        )
        expect(await judgePageChange(ask, change)).toEqual({
            matters: true,
            summary: 'Now says not to',
        })
        const sent = ask.mock.calls[0][0][1].content
        expect(sent).toContain('REMOVED:\nRun the command')
        expect(sent).toContain('ADDED:\nDo not run the command')
        expect(sent).not.toContain('Menu')
    })

    it('fails on a reply which is not a verdict', async () => {
        for (const reply of [
            'The AI request failed (503): No AI gateway is set up',
            '{"matters": "perhaps"}',
        ]) {
            await expect(
                judgePageChange(async () => reply, change),
            ).rejects.toThrow('Unusable reply')
        }
    })
})

describe('Deciding whether a change is worth a copy', () => {
    const answer = (matters: boolean) => async () =>
        JSON.stringify({ matters, summary: 'Says not to' })

    it('passes over ages and counts without asking', async () => {
        const ask = jest.fn()
        expect(
            await worthCopying(
                {
                    title: 'Thread',
                    before: 'Posted 3 days ago\n12 comments\n1.2k views',
                    after: 'Posted 4 days ago\n19 comments\n1.4k views',
                },
                ask,
            ),
        ).toEqual({ keep: false })
        expect(ask).not.toHaveBeenCalled()
    })

    it('keeps what the model says matters, with its reason', async () => {
        expect(await worthCopying(change, answer(true))).toEqual({
            keep: true,
            note: 'Says not to',
        })
        expect(await worthCopying(change, answer(false))).toEqual({
            keep: false,
        })
    })

    it('tells a watcher only of what they look for, and keeps the rest', async () => {
        const watch = { lookFor: ['the price dropping'] }
        const answers = (matters: boolean, wanted: boolean) => async () =>
            JSON.stringify({ matters, wanted, summary: 'New terms' })
        expect(await worthCopying(change, answers(true, false), watch)).toEqual(
            { keep: true, note: 'New terms' },
        )
        expect(await worthCopying(change, answers(false, true), watch)).toEqual(
            { keep: true, note: 'New terms', alert: true },
        )
        expect(
            await worthCopying(change, answers(false, false), watch),
        ).toEqual({ keep: false })
    })

    it('tells a watcher of what matters when nothing is named', async () => {
        expect(
            await worthCopying(change, answer(true), { lookFor: [] }),
        ).toEqual({ keep: true, note: 'Says not to', alert: true })
        expect(await worthCopying(change, undefined, { lookFor: [] })).toEqual({
            keep: true,
            alert: true,
        })
    })

    it('keeps the copy with no model, or one which cannot be asked', async () => {
        jest.spyOn(console, 'warn').mockImplementation(() => {})
        expect(await worthCopying(change)).toEqual({ keep: true })
        expect(await worthCopying(change, async () => 'no')).toEqual({
            keep: true,
        })
    })
})
