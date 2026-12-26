import type { ChatMessage } from '@worldbrain/memex-common/ts/summarization/index'
import type { PromptData } from '@worldbrain/memex-common/ts/summarization/types'

/** Around 25,000 words, so one huge page does not fill the request */
export const MAX_PAGE_CHARS = 150_000

const SYSTEM_PROMPT =
    'You help someone with what they are reading. Answer in Markdown, using the page contents and selections given.'

/**
 * The chat so far, with what each question refers to. Only the addresses of
 * pages are in the chat, so their text is looked up here
 */
export async function buildChatMessages(
    promptData: PromptData,
    getPageText: (url: string) => Promise<string | null>,
    getTranscript: (
        url: string,
    ) => Promise<Array<{ text: string; start: number }> | null>,
): Promise<ChatMessage[]> {
    const messages: ChatMessage[] = [{ role: 'system', content: SYSTEM_PROMPT }]
    for (const { role, message } of promptData.context.requestHistory ?? []) {
        if (role === 'assistant') {
            messages.push({ role, content: message.originalFullMessage })
            continue
        }
        const parts: string[] = []
        for (const url of (message.urls ?? []) as unknown as string[]) {
            const text = await getPageText(url)
            parts.push(
                text
                    ? `Contents of ${url}:\n${text.slice(0, MAX_PAGE_CHARS)}`
                    : `The contents of ${url} could not be read.`,
            )
        }
        const { url: videoUrl, ranges = [] } = message.mediaRanges ?? {}
        if (videoUrl && ranges.length) {
            const lines = await getTranscript(videoUrl)
            for (const { from, to } of ranges) {
                const said = lines
                    ?.filter((l) => l.start >= from && l.start <= to)
                    .map((l) => l.text)
                    .join(' ')
                parts.push(
                    said
                        ? `What is said from ${from}s to ${to}s of ${videoUrl}:\n${said}`
                        : `There is no transcript of ${videoUrl} from ${from}s to ${to}s.`,
                )
            }
        }
        for (const selection of message.selectedText ?? []) {
            parts.push(
                `Selected text:\n${String(selection).slice(0, MAX_PAGE_CHARS)}`,
            )
        }
        parts.push(message.userPrompt ?? '')
        messages.push({ role, content: parts.join('\n\n').trim() })
    }
    return messages
}
