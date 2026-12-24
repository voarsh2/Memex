import { TWITTER_AUTH_API_URL, TWITTER_TWEETS_API_URL } from './constants'
import type {
    TwitterAPI,
    TwitterAPITweet,
    TwitterAPIUser,
    TwitterAPIToken,
} from './types'
import type { ExceptionCapturer } from '../../firebase-backend/types'

export interface Dependencies {
    fetch: typeof fetch
    captureException: ExceptionCapturer
}

export class HTTPTwitterAPI implements TwitterAPI {
    private bearerToken: string
    constructor(private deps: Dependencies) {}

    private async handleError(response: Response) {
        const data = await response.json()
        const error = new Error(
            `Twitter API error - ${response.status} ${
                response.statusText
            }\nResponse details:\n${JSON.stringify(data)}`,
        )
        await this.deps.captureException(error)
        throw error
    }

    getTweetById: TwitterAPI['getTweetById'] = async (tweetId) => {
        if (!this.bearerToken) {
            throw new Error('Auth not yet setup')
        }

        const response = await this.deps.fetch(
            `${TWITTER_TWEETS_API_URL}/${tweetId}?expansions=author_id`,
            {
                method: 'GET',
                headers: {
                    Authorization: `Bearer ${this.bearerToken}`,
                },
            },
        )

        if (response.status !== 200) {
            await this.handleError(response)
        }

        const { data, includes } = (await response.json()) as {
            data: TwitterAPITweet
            includes: { users: TwitterAPIUser[] }
        }

        const user = includes.users.find((user) => user.id === data.author_id)
        return {
            text: data.text,
            name: user.name,
            username: user.username,
        }
    }

    setupAuth: TwitterAPI['setupAuth'] = async (publicKey, secretKey) => {
        const encodedCredentials = Buffer.from(
            `${publicKey}:${secretKey}`,
        ).toString('base64')

        const response = await this.deps.fetch(TWITTER_AUTH_API_URL, {
            method: 'POST',
            headers: {
                Authorization: `Basic ${encodedCredentials}`,
                'Content-Type':
                    'application/x-www-form-urlencoded;charset=UTF-8',
            },
            body: 'grant_type=client_credentials',
        })

        if (response.status !== 200) {
            await this.handleError(response)
        }

        const data = (await response.json()) as TwitterAPIToken
        if (data.token_type !== 'bearer' || !data.access_token) {
            await this.handleError(response)
        }

        this.bearerToken = data.access_token
    }
}
