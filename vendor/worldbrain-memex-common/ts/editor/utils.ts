import { YoutubePlayer } from '../services/youtube/types'
import { extractIdFromUrl } from '../utils/youtube-url'

export function constructVideoURLwithTimeStamp(url, timeStamp) {
    const brokenDownURL = breakDownURL(url)

    if (url.includes('youtube.com/watch')) {
        const videoId = extractIdFromUrl(url)

        const videoURLwithTime = `https://www.youtube.com/watch?v=${videoId}&t=${timeStamp}`

        return videoURLwithTime
    }

    if (url.includes('vimeo.com/')) {
        const baseURL = brokenDownURL[0].cleanURL

        let minutes = Math.floor(timeStamp / 60)
        let seconds = timeStamp - minutes * 60

        const vimeoTimestamp = minutes + 'm' + seconds + 's'

        const videoURLwithTime = `${baseURL}#t=${vimeoTimestamp}`

        return videoURLwithTime
    }
    // any other page with HTML5 videos
    const baseURL = brokenDownURL[0].cleanURL
    const videoURLwithTime = `${baseURL}?t=${timeStamp}`

    return videoURLwithTime
}

function breakDownURL(currentURL) {
    const url = new URL(currentURL)
    const cleanURL = url.origin + url.pathname
    const queryStrings = url.search
    const params = url.searchParams
    const videoTimestamp = params.get('t')
    const hashFragments = url.hash

    return [
        {
            cleanURL: cleanURL,
            queryStrings: queryStrings,
            videoTimeStamp: videoTimestamp ? videoTimestamp : undefined,
            parameters: params,
            hashFragments: hashFragments,
        },
    ]
}

export const getHTML5VideoTimestamp = (): [string, string] => {
    const currentURL = document.location.href

    // Check if there is already an HTML5 video on the page, so we don't have to do a lot of juggling

    let video = document.getElementsByTagName('video')[0]
    let player = document.getElementById('player')

    let timeStamp = undefined

    if (video != null) {
        timeStamp = video.currentTime
        if (timeStamp < 0) {
            timeStamp = 0
        }
        timeStamp = Math.floor(timeStamp)
        /* @ts-ignore */
    } else if (player != null) {
        /* @ts-ignore */
        timeStamp = player.currentTime
        if (timeStamp < 0) {
            timeStamp = 0
        }
        timeStamp = timeStamp.floor()
    } else {
        return [undefined, undefined]
    }

    // Once detected, figure out which source we are on and construct URL

    const videoURLWithTime = constructVideoURLwithTimeStamp(
        currentURL,
        timeStamp,
    )

    // return the videoURLwithTime and the human readable timestamp

    const timestampSecs = Math.trunc(timeStamp ?? 0)
    const humanTimestamp = `${Math.floor(timestampSecs / 60)}:${(
        timestampSecs % 60
    )
        .toString()
        .padStart(2, '0')}`

    return [videoURLWithTime, humanTimestamp]
}

function cleanYoutubeURL(url: string) {
    const originalURL = new URL(url)

    const params = originalURL.searchParams

    const videoID = params.get('v')
    const cleanURL = 'https://www.youtube.com/watch?v=' + videoID

    return cleanURL
}

export const getVideoLinkInfo = (params: {
    youtubePlayer?: YoutubePlayer
}): {
    linkWithTimestamp: string
    timestampAsText: string
} => {
    const { youtubePlayer } = params
    if (youtubePlayer) {
        const timestamp = Math.floor(youtubePlayer.getCurrentTime())

        let hours = Math.floor(timestamp / 3600)
        let minutes = Math.floor((timestamp - hours * 3600) / 60)
        let seconds = Math.floor(timestamp - hours * 3600 - minutes * 60)

        let hoursStr = hours.toString()
        let minutesStr = minutes.toString()
        let secondsStr = seconds.toString()

        if (hours < 10) {
            hoursStr = '0' + hours.toString()
        }

        if (minutes < 10) {
            minutesStr = '0' + minutes.toString()
        }
        if (seconds < 10) {
            secondsStr = ('0' + seconds).toString()
        }

        return {
            linkWithTimestamp:
                `${cleanYoutubeURL(youtubePlayer.getVideoUrl())}` +
                `&t=${timestamp}`,
            timestampAsText:
                hours === 0
                    ? [minutesStr, secondsStr].join(':')
                    : [hoursStr, minutesStr, secondsStr].join(':'),
        }
    }

    const parsedTimestamp = getHTML5VideoTimestamp()

    return {
        linkWithTimestamp: parsedTimestamp[0],
        timestampAsText: parsedTimestamp[1],
    }
}

export function getAnnotationVideoLink(
    linkInfo: ReturnType<typeof getVideoLinkInfo>,
) {
    return `[${linkInfo['timestampAsText']}](${linkInfo['linkWithTimestamp']})`
}
