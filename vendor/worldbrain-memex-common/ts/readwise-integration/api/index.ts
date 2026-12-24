import type nodeFetch from 'node-fetch'
import type { ReadwiseAPI } from './types'
import { READWISE_API_URL } from './constants'

export class HTTPReadwiseAPI implements ReadwiseAPI {
    constructor(
        private options: {
            fetch: typeof fetch | typeof nodeFetch
        },
    ) {}

    postHighlights: ReadwiseAPI['postHighlights'] = async (key, highlights) => {
        try {
            const response = await this.options.fetch(READWISE_API_URL, {
                method: 'POST',
                headers: {
                    Authorization: `Token ${key}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    highlights: highlights.map((highlight) => ({
                        ...highlight,
                        highlighted_at: highlight.highlighted_at.toISOString(),
                    })),
                }),
            })

            if (!response.ok) {
                const errorData = await response.json()
                throw new Error(
                    `Request failed with status ${response.status}: ${errorData.message}`,
                )
            }

            return { success: response.status === 200 }
        } catch (error) {
            console.error('Error posting highlights:', error)
            return { success: false, error: error.message }
        }
    }

    validateKey: ReadwiseAPI['validateKey'] = async (key) => {
        const response = await this.options.fetch(READWISE_API_URL, {
            method: 'GET',
            headers: {
                Authorization: `Token ${key}`,
                'Content-Type': 'application/json',
            },
        })
        return { success: response.status === 200 || response.status === 204 }
    }
}
