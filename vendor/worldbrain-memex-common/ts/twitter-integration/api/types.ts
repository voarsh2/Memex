export interface TwitterAPI {
    getTweetById: (tweetId: string) => Promise<TweetData>
    setupAuth: (publicKey: string, secretKey: string) => Promise<void>
}

export interface TweetData {
    username: string
    name: string
    text: string
}

export interface TwitterAPIUser {
    id: string
    name: string
    username: string
}

export interface TwitterAPITweet {
    id: string
    author_id: string
    text: string
}

export interface TwitterAPIToken {
    token_type: string
    access_token: string
}
