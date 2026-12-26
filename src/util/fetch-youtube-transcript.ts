/**
 * Captions as YouTube gives them to its Android app: its web player's caption
 * addresses answer with nothing unless they carry a token only it can make
 */
const PLAYER_URL =
    'https://www.youtube.com/youtubei/v1/player?prettyPrint=false'
const CLIENT = { clientName: 'ANDROID', clientVersion: '20.10.38' }

export interface TranscriptLine {
    text: string
    /** In seconds */
    start: number
    end: number
}

export interface TranscriptLanguage {
    lang: string
    name: string
}

interface CaptionTrack {
    baseUrl: string
    languageCode: string
    /** 'asr' when made by speech recognition */
    kind?: string
    name?: { simpleText?: string; runs?: Array<{ text: string }> }
}

async function getCaptionTracks(videoId: string): Promise<CaptionTrack[]> {
    const response = await fetch(PLAYER_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ context: { client: CLIENT }, videoId }),
    })
    if (!response.ok) {
        throw new Error(`YouTube answered ${response.status}`)
    }
    const player = await response.json()
    return (
        player.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? []
    )
}

/** Written captions before recognised speech, in the language asked for */
export function chooseCaptionTrack<
    Track extends { languageCode: string; kind?: string }
>(tracks: Track[], language: string): Track | undefined {
    const spoken = tracks.filter((t) => t.languageCode.startsWith(language))
    return spoken.find((t) => t.kind !== 'asr') ?? spoken[0] ?? tracks[0]
}

export function readCaptions(captions: {
    events?: Array<{
        tStartMs: number
        dDurationMs?: number
        segs?: Array<{ utf8?: string }>
    }>
}): TranscriptLine[] {
    const lines: TranscriptLine[] = []
    for (const event of captions.events ?? []) {
        const text = (event.segs ?? [])
            .map((part) => part.utf8 ?? '')
            .join('')
            .replace(/\s+/g, ' ')
            .trim()
        if (text) {
            const start = event.tStartMs / 1000
            const end = start + (event.dDurationMs ?? 0) / 1000
            lines.push({ text, start, end })
        }
    }
    return lines
}

/** Null when the video has no captions, or they could not be had */
export async function fetchYoutubeTranscript(
    videoId: string,
    language = 'en',
): Promise<TranscriptLine[] | null> {
    try {
        const track = chooseCaptionTrack(
            await getCaptionTracks(videoId),
            language,
        )
        if (!track) {
            return null
        }
        const url = new URL(track.baseUrl)
        url.searchParams.set('fmt', 'json3')
        const response = await fetch(url.toString())
        if (!response.ok) {
            throw new Error(`YouTube answered ${response.status}`)
        }
        return readCaptions(await response.json())
    } catch (err) {
        console.error('Could not get the video transcript', err)
        return null
    }
}

export async function fetchAvailableTranscriptLanguages(
    videoId: string,
): Promise<{ availableLanguages: TranscriptLanguage[] }> {
    const tracks = await getCaptionTracks(videoId)
    return {
        availableLanguages: tracks.map((track) => ({
            lang: track.languageCode,
            name:
                track.name?.simpleText ??
                track.name?.runs?.map((run) => run.text).join('') ??
                track.languageCode,
        })),
    }
}
