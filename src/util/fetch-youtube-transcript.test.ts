import {
    chooseCaptionTrack,
    readCaptions,
} from './fetch-youtube-transcript'

describe('YouTube captions', () => {
    it('reads lines with their times, dropping empty ones', () => {
        expect(
            readCaptions({
                events: [
                    { tStartMs: 0, dDurationMs: 500 },
                    {
                        tStartMs: 1200,
                        dDurationMs: 2000,
                        segs: [{ utf8: 'All right,\n' }, { utf8: 'so here' }],
                    },
                    { tStartMs: 4000, segs: [{ utf8: '\n' }] },
                ],
            }),
        ).toEqual([{ text: 'All right, so here', start: 1.2, end: 3.2 }])
    })

    it('prefers written captions in the language asked for', () => {
        const tracks = [
            { languageCode: 'de' },
            { languageCode: 'en', kind: 'asr' },
            { languageCode: 'en-GB' },
        ]
        expect(chooseCaptionTrack(tracks, 'en')).toBe(tracks[2])
        expect(chooseCaptionTrack(tracks.slice(0, 2), 'en')).toBe(tracks[1])
        expect(chooseCaptionTrack(tracks, 'fr')).toBe(tracks[0])
        expect(chooseCaptionTrack([], 'en')).toBeUndefined()
    })
})
