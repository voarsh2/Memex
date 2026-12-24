import type { AImodels, PromptData, SummarizeChunk } from './types'

export class SummarizationService {
    private runningStreamsCount = 0
    private shouldInterruptStream = false

    constructor(private opts: { serviceURL: string }) {}

    async *queryAI(
        originalUrl?: string,
        textToProcess?: string,
        queryPrompt?,
        apiKey?: string,
        preventInterruption?: boolean,
        AImodel?: AImodels,
        promptData?: PromptData,
    ): AsyncIterable<SummarizeChunk> {
        try {
            // Only allow one stream to be running at any time
            if (this.runningStreamsCount > 0 && !preventInterruption) {
                this.shouldInterruptStream = true
            }
            this.runningStreamsCount++
            const url = `${this.opts.serviceURL}/summarize`

            const response = await fetch(url, {
                method: 'POST',
                body: JSON.stringify({
                    originalUrl,
                    textToProcess,
                    queryPrompt,
                    apiKey,
                    AImodel,
                    promptData,
                }),
                headers: { 'Content-Type': 'application/json' },
            })

            if (!response.ok) {
                this.runningStreamsCount--
                this.shouldInterruptStream = false
                return
            }
            const reader = response.body?.getReader()

            if (!reader) {
                this.runningStreamsCount--
                this.shouldInterruptStream = false
                return
            }

            const textDecoder = new TextDecoder()
            while (true) {
                const { done, value } = await reader.read()
                if (done) {
                    break
                }

                // Cancel any running stream if the interrupt flag is set
                if (this.shouldInterruptStream) {
                    this.shouldInterruptStream = false
                    await reader.cancel()
                    break
                }
                const decodedValueStep1 = textDecoder.decode(value).trim()
                const decodedValue = decodedValueStep1.replace(
                    /(?!\\n|\\")\\/g,
                    '',
                )
                try {
                    // const [_, serializedData] = decodedValue.split('data: ') // There's a leading 'data: ' string on all the chunks
                    const processedChunk = this.processChunk(decodedValue)

                    for (let chunk of processedChunk) {
                        const deserializedData = chunk as SummarizeChunk

                        this.shouldInterruptStream = false

                        yield deserializedData
                    }
                } catch (e) {
                    console.error(
                        'Error deserializing page summary value:',
                        decodedValue,
                    )
                    this.shouldInterruptStream = false
                    this.runningStreamsCount--
                    console.error(e)
                }
            }

            this.shouldInterruptStream = false
            this.runningStreamsCount--
        } catch (e) {
            this.shouldInterruptStream = false
            this.runningStreamsCount--
        }
    }

    processChunk(chunk) {
        var regex = /{[\s\S]*?}/g

        var matches = chunk.match(regex)

        var concatenatedString = ''
        let processedChunks = []
        if (matches && matches.length > 0) {
            for (let match of matches) {
                let escapedMatch = match.replace(/\n/g, '\\n')

                const matchJSON = JSON.parse(escapedMatch)
                let value = matchJSON['t']
                value = value.replace(/\\n/g, '\n')
                const updatedToken = { t: value }
                processedChunks.push(updatedToken)
            }
        }
        return processedChunks
    }

    async summarizeText(text: string, prompt: string) {
        const url = `${this.opts.serviceURL}/summarizeText`
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                textSnippet: text,
                prompt: prompt,
            }),
        })
        return (await response.json()) as
            | { status: 'success'; choices: Array<{ text: string }> }
            | { status: 'prompt-too-long' }
            | { status: 'unknown-error' }
    }

    async isApiKeyValid(apiKey: string): Promise<boolean> {
        const testUrl = `https://api.openai.com/v1/engines`
        try {
            const response = await fetch(testUrl, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${apiKey}`,
                },
            })
            if (response.ok) {
                return true
            } else {
                console.error(
                    'API key validation failed with status:',
                    response.status,
                )
                return false
            }
        } catch (error) {
            console.error('Error validating API key:', error)
            return false
        }
    }
}
