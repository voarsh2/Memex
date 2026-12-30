import {
    chooseFrames,
    findStoryboardSpec,
    readStoryboard,
} from './fetch-youtube-frames'

const SPEC = [
    'https://i.ytimg.com/sb/abc/storyboard3_L$L/$N.jpg?sqp=q',
    '48#27#100#10#10#0#default#rs$zero',
    '80#45#661#10#10#10000#M$M#rs$one',
    '160#90#661#5#5#10000#M$M#rs$two',
].join('|')

describe('YouTube preview pictures', () => {
    it('uses the largest, at times spread over the range', () => {
        const board = readStoryboard(SPEC)

        expect(board.width).toEqual(160)
        expect(board.sheetUrl(3)).toEqual(
            'https://i.ytimg.com/sb/abc/storyboard3_L2/M3.jpg?sqp=q&sigh=rs$two',
        )
        expect(chooseFrames(board, { from: 0, to: 640 }, 2)).toEqual([
            // The 17th frame: fourth row, second across
            { time: 160, sheet: 0, x: 160, y: 270 },
            // The 49th: the second sheet's last row
            { time: 480, sheet: 1, x: 480, y: 360 },
        ])
    })

    it('finds their description in a watch page', () => {
        const page =
            '{"storyboards":{"playerStoryboardSpecRenderer":{"spec":"https://i.ytimg.com/a?x=1\\u0026y=2|48#27","recommendedLevel":2}}}'

        expect(findStoryboardSpec(page)).toEqual(
            'https://i.ytimg.com/a?x=1&y=2|48#27',
        )
        expect(findStoryboardSpec('<html></html>')).toBeNull()
    })

    it('does not repeat a picture in a short range', () => {
        const frames = chooseFrames(
            readStoryboard(SPEC),
            { from: 0, to: 20 },
            16,
        )

        expect(frames.map((f) => f.time)).toEqual([0, 10])
    })
})
