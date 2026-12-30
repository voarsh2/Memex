import { TextDecoder, TextEncoder } from 'util'
import { ReadableStream } from 'stream/web'
import {
    readChatStream,
    SummarizationService,
} from '@worldbrain/memex-common/ts/summarization/index'
import { buildChatMessages, ChatSources } from './messages'

const sources = (given: Partial<ChatSources> = {}): ChatSources => ({
    pageText: async () => null,
    transcript: async () => [],
    frames: async () => [],
    ...given,
})

Object.assign(globalThis, { TextDecoder })

const chat: any = {
    context: {
        requestHistory: [
            {
                role: 'user',
                message: {
                    userPrompt: 'Summarise this',
                    urls: ['https://a.example/page', 'https://b.example/gone'],
                    selectedText: ['a selection'],
                },
            },
            {
                role: 'assistant',
                message: { originalFullMessage: 'A summary' },
            },
            { role: 'user', message: { userPrompt: 'And shorter?' } },
        ],
    },
}

const streamOf = (chunks: string[]) =>
    new ReadableStream({
        start(controller) {
            for (const chunk of chunks) {
                controller.enqueue(new TextEncoder().encode(chunk))
            }
            controller.close()
        },
    }) as any

describe('AI chat requests', () => {
    it('gives the model the text of the pages asked about', async () => {
        const messages = await buildChatMessages(
            chat,
            sources({
                pageText: async (url) =>
                    url.includes('a.example') ? 'The page text' : null,
            }),
        )

        expect(messages.map((m) => m.role)).toEqual([
            'system',
            'user',
            'assistant',
            'user',
        ])
        expect(messages[1].content).toEqual(
            [
                'Contents of https://a.example/page:\nThe page text',
                'The contents of https://b.example/gone could not be read.',
                'Selected text:\na selection',
                'Summarise this',
            ].join('\n\n'),
        )
        expect(messages[3].content).toEqual('And shorter?')
    })

    it('gives the words of the part of a video asked about', async () => {
        const messages = await buildChatMessages(
            {
                context: {
                    requestHistory: [
                        {
                            role: 'user',
                            message: {
                                userPrompt: 'What is this bit?',
                                mediaRanges: {
                                    url: 'https://www.youtube.com/watch?v=abcdefghijk',
                                    ranges: [{ from: 10, to: 20 }],
                                },
                            },
                        },
                    ],
                },
            } as any,
            sources({
                transcript: async () => [
                    { text: 'before', start: 5 },
                    { text: 'during', start: 12 },
                    { text: 'after', start: 25 },
                ],
            }),
        )

        expect(messages[1].content).toEqual(
            `What is said from 10s to 20s of https://www.youtube.com/watch?v=abcdefghijk:\n[0:12, t=12] during\n\nWhenever you say when something happens, link the time like this, with t in seconds: [1:05](https://www.youtube.com/watch?v=abcdefghijk&t=65)\n\nWhat is this bit?`,
        )
    })

    it('sends a one-off question which comes without a chat', async () => {
        const messages = await buildChatMessages(
            {
                context: {
                    mediaRanges: {
                        url: 'https://www.youtube.com/watch?v=abcdefghijk',
                        ranges: [{ from: 10, to: 20 }],
                    },
                },
                userPrompt: 'Summarise this',
            } as any,
            sources({
                transcript: async () => [{ text: 'during', start: 12 }],
                frames: async () => [
                    { time: 15, image: 'data:image/jpeg;base64,x' },
                ],
            }),
        )

        expect(messages.slice(1)).toEqual([
            {
                role: 'user',
                content: [
                    {
                        type: 'text',
                        text: `What is said from 10s to 20s of https://www.youtube.com/watch?v=abcdefghijk:\n[0:12, t=12] during\n\nWhenever you say when something happens, link the time like this, with t in seconds: [1:05](https://www.youtube.com/watch?v=abcdefghijk&t=65)\n\nSummarise this`,
                    },
                    { type: 'text', text: 'The video at 0:15:' },
                    {
                        type: 'image_url',
                        image_url: { url: 'data:image/jpeg;base64,x' },
                    },
                ],
            },
        ])
    })

    it('sends pictures for the latest video question only', async () => {
        const ask = (from: number) => ({
            role: 'user',
            message: {
                userPrompt: 'And here?',
                mediaRanges: {
                    url: 'https://www.youtube.com/watch?v=abcdefghijk',
                    ranges: [{ from, to: from + 10 }],
                },
            },
        })
        const messages = await buildChatMessages(
            {
                context: {
                    requestHistory: [
                        ask(10),
                        ask(50),
                        { role: 'user', message: { userPrompt: 'Why?' } },
                    ],
                },
            } as any,
            sources({
                frames: async (_, { from }) => [
                    { time: from, image: 'data:,x' },
                ],
            }),
        )

        expect(
            messages.slice(1).map(({ content }) => Array.isArray(content)),
        ).toEqual([false, true, false])
    })

    it('asks again without pictures when they are refused', async () => {
        const sent: any[] = []
        const fetchBefore = global.fetch
        global.fetch = (async (url: string, { body }: { body: string }) => {
            sent.push(JSON.parse(body).messages)
            return {
                ok: false,
                status: 400,
                json: async () => ({ error: { message: 'No' } }),
            }
        }) as any

        for await (const _ of new SummarizationService().queryAI(
            { url: 'http://localhost/chat', headers: {} },
            'model',
            [
                {
                    role: 'user',
                    content: [
                        { type: 'text', text: 'What is this?' },
                        { type: 'image_url', image_url: { url: 'data:,x' } },
                    ],
                },
            ],
        )) {
        }
        global.fetch = fetchBefore

        expect(sent.length).toBe(2)
        expect(sent[1]).toEqual([{ role: 'user', content: 'What is this?' }])
    })

    it('reads a reply whose events are split between chunks', async () => {
        const event = (content: string) =>
            `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`
        const whole = event('Hello, ') + event('world') + 'data: [DONE]\n\n'
        let text = ''
        for await (const part of readChatStream(
            streamOf([
                whole.slice(0, 17),
                whole.slice(17, 60),
                whole.slice(60),
            ]),
        )) {
            text += part
        }
        expect(text).toEqual('Hello, world')
    })
})
