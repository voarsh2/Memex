import type {
    ChatContentPart,
    ChatMessage,
} from '@worldbrain/memex-common/ts/summarization/index'
import type {
    MediaRange,
    MediaRanges,
    PromptData,
} from '@worldbrain/memex-common/ts/summarization/types'
import {
    extractIdFromUrl,
    videoTime,
} from '@worldbrain/memex-common/ts/utils/youtube-url'

/** Around 25,000 words, so one huge page does not fill the request */
export const MAX_PAGE_CHARS = 150_000

const SYSTEM_PROMPT =
    'You help someone with what they are reading. Answer in Markdown, using the page contents and selections given.'

/** Timed every half minute or so, for the model to say when things happen */
function timedTranscript(lines: Array<{ text: string; start: number }>) {
    const parts: string[] = []
    let timed = -Infinity
    for (const { text, start } of lines) {
        if (start - timed >= 30) {
            timed = start
            parts.push(`\n[${videoTime(start)}, t=${Math.floor(start)}]`)
        }
        parts.push(text)
    }
    return parts.join(' ').trim()
}

type TranscriptLine = { text: string; start: number }
type Frame = { time: number; image: string }

/** Where what a question refers to is looked up */
export interface ChatSources {
    pageText: (url: string) => Promise<string | null>
    transcript: (videoId: string) => Promise<TranscriptLine[] | null>
    frames: (videoId: string, range: MediaRange) => Promise<Frame[]>
}

async function describePages(urls: string[], sources: ChatSources) {
    const parts: string[] = []
    for (const url of urls) {
        const text = await sources.pageText(url)
        parts.push(
            text
                ? `Contents of ${url}:\n${text.slice(0, MAX_PAGE_CHARS)}`
                : `The contents of ${url} could not be read.`,
        )
    }
    return parts
}

async function describeVideo(
    { url, ranges }: MediaRanges,
    sources: ChatSources,
) {
    const videoId = extractIdFromUrl(url)
    const lines = videoId ? await sources.transcript(videoId) : null
    const parts = ranges.map(({ from, to }) => {
        const said = timedTranscript(
            lines?.filter((l) => l.start >= from && l.start <= to) ?? [],
        )
        return said
            ? `What is said from ${from}s to ${to}s of ${url}:\n${said}`
            : `There is no transcript of ${url} from ${from}s to ${to}s.`
    })
    parts.push(
        `Whenever you say when something happens, link the time like this, with t in seconds: [1:05](https://www.youtube.com/watch?v=${videoId}&t=65)`,
    )
    return parts
}

/** The question, with pictures of the parts of the video it is about */
async function addPictures(
    text: string,
    { url, ranges }: MediaRanges,
    sources: ChatSources,
): Promise<ChatMessage['content']> {
    const videoId = extractIdFromUrl(url)
    const frames: Frame[] = []
    for (const range of videoId ? ranges : []) {
        frames.push(...(await sources.frames(videoId, range)))
    }
    if (!frames.length) {
        return text
    }
    const parts: ChatContentPart[] = [{ type: 'text', text }]
    for (const { time, image } of frames) {
        parts.push(
            { type: 'text', text: `The video at ${videoTime(time)}:` },
            { type: 'image_url', image_url: { url: image } },
        )
    }
    return parts
}

/** The part of a video a question is about, if it is about one */
const videoOf = ({ mediaRanges }: { mediaRanges?: MediaRanges }) =>
    mediaRanges?.url && mediaRanges.ranges?.length ? mediaRanges : null

/**
 * The chat so far, with what each question refers to. Only the addresses of
 * pages are in the chat, so their text is looked up here
 */
export async function buildChatMessages(
    promptData: PromptData,
    sources: ChatSources,
): Promise<ChatMessage[]> {
    const messages: ChatMessage[] = [{ role: 'system', content: SYSTEM_PROMPT }]
    // A one-off question, such as a YouTube AI note, comes without a chat
    const history = promptData.context.requestHistory ?? [
        {
            role: 'user',
            message: {
                ...promptData.context,
                userPrompt: promptData.userPrompt,
            },
        },
    ]
    // Pictures are large, so only the latest question about a video has them
    const latestAboutVideo = [...history]
        .reverse()
        .find(({ role, message }) => role !== 'assistant' && videoOf(message))
    for (const entry of history) {
        const { role, message } = entry
        if (role === 'assistant') {
            messages.push({ role, content: message.originalFullMessage })
            continue
        }
        const urls = (message.urls ?? []) as unknown as string[]
        const video = videoOf(message)
        const text = [
            ...(await describePages(urls, sources)),
            ...(video ? await describeVideo(video, sources) : []),
            ...(message.selectedText ?? []).map(
                (selection) =>
                    `Selected text:\n${String(selection).slice(
                        0,
                        MAX_PAGE_CHARS,
                    )}`,
            ),
            message.userPrompt ?? '',
        ]
            .join('\n\n')
            .trim()
        messages.push({
            role,
            content:
                video && entry === latestAboutVideo
                    ? await addPictures(text, video, sources)
                    : text,
        })
    }
    return messages
}
