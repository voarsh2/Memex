import type { TweetData } from './api/types'
import { TWITTER_STATUS_URL_PATTERN } from './constants'

export function tweetDataToTitle(tweet: TweetData): string {
    return `${tweet.name} on Twitter: "${tweet.text}"`
}

export const isUrlATweet = (url: string): boolean =>
    TWITTER_STATUS_URL_PATTERN.test(url)
