import type { AIModelList, SummarizeChunk } from './types'

export type ChatContentPart =
    | { type: 'text'; text: string }
    | { type: 'image_url'; image_url: { url: string } }

export interface ChatMessage {
    role: 'system' | 'user' | 'assistant'
    /** Parts are for pictures, which not every model can read */
    content: string | ChatContentPart[]
}

/** Somewhere which speaks the OpenAI chat format */
export interface ChatEndpoint {
    url: string
    headers: { [name: string]: string }
}

export const OPEN_AI_BASE_URL = 'https://api.openai.com/v1'

const NOT_FOR_CHAT =
    /embed|whisper|tts|transcribe|dall-e|image|moderation|realtime|audio|sora/i

export class SummarizationService {
    private current: AbortController | null = null

    /** Ends a reply which is being waited for */
    stop() {
        this.current?.abort()
    }

    /** The reply, as it arrives. Asking again stops the one before */
    async *queryAI(
        endpoint: ChatEndpoint,
        model: string,
        messages: ChatMessage[],
    ): AsyncIterable<SummarizeChunk> {
        this.current?.abort()
        const controller = (this.current = new AbortController())
        try {
            const ask = (asked: ChatMessage[]) =>
                fetch(endpoint.url, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        ...endpoint.headers,
                    },
                    body: JSON.stringify({
                        model,
                        messages: asked,
                        stream: true,
                    }),
                    signal: controller.signal,
                })
            let response = await ask(messages)
            // Not every model can read pictures: one which refuses the request
            // is asked again without them
            if (
                !response.ok &&
                messages.some(({ content }) => Array.isArray(content))
            ) {
                await response.body?.cancel()
                response = await ask(messages.map(withoutPictures))
            }
            if (!response.ok) {
                yield { t: await describeFailure(response) }
                return
            }
            for await (const text of readChatStream(response.body)) {
                yield { t: text }
            }
        } catch (err) {
            if (!controller.signal.aborted) {
                yield { t: `The AI request failed: ${err.message}` }
            }
        }
    }

    /** What a "/models" address offers, in the OpenAI format */
    async listModels(
        url: string,
        headers: ChatEndpoint['headers'],
    ): Promise<AIModelList> {
        const response = await fetch(url, { headers })
        if (!response.ok) {
            return { models: [], error: await describeFailure(response) }
        }
        const body = await response.json()
        // Providers also list models which cannot chat. Newest first, where
        // they say when each one was made
        const models = body.data
            .filter(({ id }) => !NOT_FOR_CHAT.test(id))
            .sort((a, b) => (b.created ?? 0) - (a.created ?? 0))
            .map(({ id, name }) => ({ id, name: name ?? id }))
        return { models, defaultModel: body.default ?? models[0]?.id }
    }

    async isApiKeyValid(apiKey: string, baseUrl = OPEN_AI_BASE_URL) {
        try {
            const response = await fetch(`${baseUrl}/models`, {
                headers: { Authorization: `Bearer ${apiKey}` },
            })
            return response.ok
        } catch (error) {
            console.error('Error validating API key:', error)
            return false
        }
    }
}

/** The question alone, without the pictures and the words between them */
function withoutPictures({ role, content }: ChatMessage): ChatMessage {
    if (typeof content === 'string') {
        return { role, content }
    }
    const [question] = content
    return { role, content: question.type === 'text' ? question.text : '' }
}

async function describeFailure(response: Response) {
    let message: string
    try {
        const body = await response.json()
        message = body?.error?.message ?? body?.message
    } catch {}
    return `The AI request failed (${response.status})${
        message ? `: ${message}` : ''
    }`
}

/** The text in a stream of chat completion events */
export async function* readChatStream(
    body: ReadableStream<Uint8Array>,
): AsyncIterable<string> {
    const reader = body.getReader()
    const decoder = new TextDecoder()
    let unread = ''
    while (true) {
        const { done, value } = await reader.read()
        unread += decoder.decode(value, { stream: !done })
        const lines = unread.split('\n')
        // An event can be split between two chunks
        unread = done ? '' : lines.pop()
        for (const line of lines) {
            const data = line.startsWith('data:') && line.slice(5).trim()
            if (!data || data === '[DONE]') {
                continue
            }
            const text = JSON.parse(data).choices?.[0]?.delta?.content
            if (text) {
                yield text
            }
        }
        if (done) {
            return
        }
    }
}
