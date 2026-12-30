import { readChapters } from './youtube-watch-page'

const chapter = (title: string, millis: number) =>
    `{"chapterRenderer":{"title":{"simpleText":${JSON.stringify(
        title,
    )}},"timeRangeStartMillis":${millis},"other":1}}`

describe('chapters in a YouTube watch page', () => {
    it('reads each once, in order, up to where the next starts', () => {
        const page = [
            '{"lengthSeconds":"300"}',
            chapter('A "second" part', 90000),
            chapter('Start', 0),
            chapter('Start', 0),
        ].join(',')

        expect(readChapters(page)).toEqual([
            { title: 'Start', start: 0, end: 90 },
            { title: 'A "second" part', start: 90, end: 300 },
        ])
    })

    it('finds none in a video without them', () => {
        expect(readChapters('{"lengthSeconds":"300"}')).toEqual([])
    })
})
