import type fetch from 'node-fetch'
import type { OpenGraphSiteLookupResponse } from './types'
import {
    CLOUDFLARE_WORKER_URLS,
    TWEET_ROUTE,
} from '../content-sharing/storage/constants'

export const buildTwitterTitleFromOGResponse = (
    ogRes: OpenGraphSiteLookupResponse,
): string =>
    `${ogRes.hybridGraph.title}: ${ogRes.hybridGraph.description} / Twitter`

export const buildOGSiteLookupAPIUrl = (args: {
    originalPageUrl: string
    appId: string
    fullRender?: boolean
}): string =>
    `https://opengraph.io/api/1.1/site/${encodeURIComponent(
        args.originalPageUrl,
    )}?app_id=${args.appId}&full_render=${args.fullRender ?? false}`

function getTitleFromOGSiteResponse(
    response: OpenGraphSiteLookupResponse,
): string | null {
    let title: string

    if (response.hybridGraph.url?.includes('twitter.com')) {
        title = buildTwitterTitleFromOGResponse(response)
    } else {
        title = response.hybridGraph.title
    }

    return title?.length ? title : null
}

export const fetchTitleFromOpenGraphData = async (args: {
    fetch: typeof fetch
    fullRender?: boolean
    appId?: string
    originalPageUrl: string
}): Promise<string | null> => {
    if (!args.appId) {
        return null
    }

    const response = await args.fetch(
        buildOGSiteLookupAPIUrl({
            originalPageUrl: args.originalPageUrl,
            appId: args.appId!,
            fullRender: args.fullRender,
        }),
    )
    if (!response.ok) {
        throw new Error(
            `Could not fetch Open Graph data: ${response.status} - ${response.statusText}`,
        )
    }
    const responseJSON = (await response.json()) as OpenGraphSiteLookupResponse
    return getTitleFromOGSiteResponse(responseJSON)
}
export const fetchTitleFromTwitterAPI = async (
    tweetURL: string,
    environment?: 'production' | 'staging',
    fetcher: typeof fetch,
): Promise<string | null> => {
    const workerUrl =
        environment === 'production'
            ? CLOUDFLARE_WORKER_URLS.production
            : CLOUDFLARE_WORKER_URLS.staging

    const response = await fetcher(
        workerUrl + TWEET_ROUTE + '?url=' + encodeURIComponent(tweetURL),
        {
            method: 'GET',
        },
    )

    if (!response.ok) {
        throw new Error(
            `Could not fetch Twitter data via Cloudflare: ${response.status} - ${response.statusText}`,
        )
    }
    const responseJSON = await response.json()
    return getTitleFromTwitterResponse(responseJSON)
}

function getTitleFromTwitterResponse(response) {
    if (response.error) {
        throw new Error(response.error)
    }

    let tweetText

    if (response.data.note_tweet) {
        tweetText = response.data.note_tweet.text
    } else {
        tweetText = response.data.text
    }

    let tweetAuthorID = response.data.author_id
    let tweetAuthorName = response.includes.users.find(
        (user) => user.id === tweetAuthorID,
    ).name

    return `${tweetAuthorName} on Twitter: \"${tweetText}" / X`
}
