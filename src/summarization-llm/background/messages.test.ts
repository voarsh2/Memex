import { TextDecoder, TextEncoder } from 'util'
import { ReadableStream } from 'stream/web'
import { readChatStream } from '@worldbrain/memex-common/ts/summarization/index'
import { buildChatMessages } from './messages'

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
            async (url) => (url.includes('a.example') ? 'The page text' : null),
            async () => null,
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
                                    url: 'https://youtu.be/x',
                                    ranges: [{ from: 10, to: 20 }],
                                },
                            },
                        },
                    ],
                },
            } as any,
            async () => null,
            async () => [
                { text: 'before', start: 5 },
                { text: 'during', start: 12 },
                { text: 'after', start: 25 },
            ],
        )

        expect(messages[1].content).toEqual(
            'What is said from 10s to 20s of https://youtu.be/x:\nduring\n\nWhat is this bit?',
        )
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
