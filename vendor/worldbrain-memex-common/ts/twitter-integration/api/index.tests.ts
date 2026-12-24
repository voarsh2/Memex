import type { TwitterAPI, TweetData } from './types'

export class MemoryTwitterAPI implements TwitterAPI {
    private bearerToken: string
    constructor(
        private opts: {
            testTweetData: TweetData
            errorOnGetTweet?: boolean
        },
    ) {}

    getTweetById: TwitterAPI['getTweetById'] = async (tweetId) => {
        if (!this.bearerToken) {
            throw new Error('Auth not yet setup')
        }

        if (this.opts.errorOnGetTweet) {
            throw new Error('simulated API error')
        }

        return this.opts.testTweetData
    }

    setupAuth: TwitterAPI['setupAuth'] = async (publicKey, secretKey) => {
        this.bearerToken = `${publicKey}:${secretKey}`
    }
}
