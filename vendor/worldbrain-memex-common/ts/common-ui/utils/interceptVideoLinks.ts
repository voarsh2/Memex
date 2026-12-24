import { extractIdFromUrl, isUrlYTVideo } from '../../utils/youtube-url'

export function interceptLinks(e, contextLocation, getYoutubePlayer) {
    if (e.target.nodeName === 'A') {
        e.stopPropagation()
        // take the target url and strip the video ID
        let targetURL = e.target.href

        /// base target url information
        let URLtarget = new URL(targetURL)
        let cleanURLtarget = URLtarget.origin + URLtarget.pathname

        /// extract timestamp from target video
        let targetParams = URLtarget.searchParams
        let value = targetParams.get('t')

        // detect if on dashboard or inpage

        if (contextLocation === 'dashboard' || contextLocation === 'webUI') {
            // check if there is iframe video class with attribute embed src and that ID
            if (isUrlYTVideo(targetURL) && targetParams.get('t')) {
                const youtubePlayer = getYoutubePlayer()

                if (youtubePlayer) {
                    let targetVideoID = extractIdFromUrl(targetURL)
                    let targetVideoTimestamp = targetParams.get('t').toString()
                    if (targetVideoTimestamp.includes('s')) {
                        let withoutS = targetVideoTimestamp.replace('s', '')
                        targetVideoTimestamp = withoutS
                    }
                    const playerVideoID =
                        youtubePlayer.playerInfo.videoData.video_id

                    if (playerVideoID === targetVideoID) {
                        youtubePlayer.seekTo(targetVideoTimestamp)
                        e.preventDefault()
                    }
                }
            } else if (
                targetURL.includes('https://vimeo.com/') &&
                targetURL.includes('#t=')
            ) {
                const videos = document.getElementsByClassName('videoFrame')
                for (const video of Object(videos)) {
                    const videoEmbedURL = video.getAttribute('src')
                    const cleanEmbedURL = new URL(videoEmbedURL)
                    const cleanEmbedURLPath =
                        cleanEmbedURL.origin + cleanEmbedURL.pathname
                    const targetVideoID = cleanURLtarget.split('vimeo.com/')[1]
                    const existingEmbedVideoID = cleanEmbedURLPath.split(
                        'video/',
                    )[1]

                    const existingEmbed = cleanEmbedURLPath

                    const targetTimestamp = URLtarget.hash

                    const newEmbedURL =
                        existingEmbed + '?autoplay=1' + targetTimestamp

                    if (existingEmbedVideoID === targetVideoID) {
                        video.setAttribute('src', newEmbedURL)
                        e.preventDefault()
                    }
                }
            } else {
                window.open(targetURL, '_blank')
            }
        } else if (contextLocation === 'in-page') {
            let currentURL = e.target.baseURI

            const urlParams = new URLSearchParams(new URL(currentURL).search)
            urlParams.forEach((value, key) => {
                if (key !== 'v') urlParams.delete(key)
            })
            currentURL = currentURL.split('?')[0] + '?' + urlParams.toString()

            let URLcurrent = new URL(currentURL)

            let cleanURLcurrent = (
                URLcurrent.origin + URLcurrent.pathname
            ).toString()
            // check if youtube or vimeo main page

            if (isUrlYTVideo(currentURL) && targetParams.get('t')) {
                let targetVideoID = extractIdFromUrl(targetURL)
                let currentVideoID = extractIdFromUrl(currentURL)

                if (targetVideoID === currentVideoID) {
                    /* @ts-ignore */
                    let video = document.getElementsByTagName('video')[0]

                    video.currentTime = parseInt(value.replace('s', ''))
                    e.preventDefault()
                    e.stopPropagation()
                }
            } else if (
                currentURL.includes('vimeo.com/') &&
                targetURL.includes('https://vimeo.com/') &&
                targetURL.includes('#t=')
            ) {
                let value = targetURL.split('#t=')[1]
                let valueInSeconds =
                    parseInt(value.split('m')[0]) * 60 +
                    parseInt(value.split('m')[1].replace('s'))

                if (targetURL.split('#t=')[0] === currentURL.split('#t=')[0]) {
                    const player = document.getElementsByTagName('video')[0]

                    player.play()
                    player.currentTime = valueInSeconds
                    e.preventDefault()
                }
            } else if (
                ///Any other player with an HTML5 video on the page
                cleanURLtarget === cleanURLcurrent &&
                (targetURL.includes('?t=') || targetURL.includes('&t='))
            ) {
                const video = document.getElementsByTagName('video')[0]
                const player = document.getElementById('player')

                if (video != null) {
                    video.currentTime = parseInt(value)
                }

                // ignoring TS checks here it wrongly detects a type error that works fine in practice

                /* @ts-ignore */ if (player != null) {
                    /* @ts-ignore */
                    player.currentTime = parseInt(value)
                }

                e.preventDefault()
            } else {
                window.open(targetURL, '_blank')
            }
        }
    }
}
