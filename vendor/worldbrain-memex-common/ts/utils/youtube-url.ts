export const extractIdFromUrl = (url: string): string => {
    try {
        const isLongUrl = url.includes('youtube.com/')
        const isShortUrl = url.includes('youtu.be/')

        const urlObj = new URL(url)
        let videoId: string | undefined

        if (isShortUrl) {
            videoId = urlObj.pathname.split('/')[1]
            // Remove any query or hash parts that might be appended to the video ID
            videoId = videoId.split(/[?#&]/)[0]
        } else if (isLongUrl) {
            videoId = urlObj.searchParams.get('v')
        }

        if (!videoId) {
            throw new Error(
                'Could not extract YouTube video ID from URL: ' + url,
            )
        }

        return videoId
    } catch (e) {
        return null
    }
}

export const YOUTUBE_URLS = ['youtube.com/', 'youtu.be/']

export const isUrlYTVideo = (url?: string): boolean => {
    if (!url?.length) {
        return false
    }
    const isLongUrl = url.includes(YOUTUBE_URLS[0])
    const isShortUrl = url.includes(YOUTUBE_URLS[1])

    return isLongUrl || isShortUrl
}

export const VIDEO_PROVIDER_URLS = [
    'odysee.com/',
    'bitchute.com/',
    'crowdbunker.com/',
    'dailymotion.com/',
    'vimeo.com/',
]

export const isSupportedVideoDomain = (url: string): boolean => {
    return VIDEO_PROVIDER_URLS.some((domain) => url.startsWith(domain))
}

export const isUrlMemexSupportedVideo = (url: string): boolean => {
    return isUrlYTVideo(url) || isSupportedVideoDomain(url)
}

/** A time in a video as players show it, like 75:09 */
export const videoTime = (seconds: number) =>
    `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(
        2,
        '0',
    )}`
