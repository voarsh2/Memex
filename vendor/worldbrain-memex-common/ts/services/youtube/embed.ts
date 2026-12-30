import { YoutubePlayer, YoutubeServiceOptions } from './types'

const ORIGIN = 'https://www.youtube.com'

/**
 * For where YouTube's player script may not be run, like an extension's pages:
 * shows the embedded player and talks to it with the messages that script sends
 */
export function createEmbedYoutubeServiceOptions(): YoutubeServiceOptions {
    return {
        async createYoutubePlayer(elementId, { videoId }) {
            const iframe = document.createElement('iframe')
            iframe.id = elementId
            iframe.src = `${ORIGIN}/embed/${videoId}?enablejsapi=1`
            iframe.allow = 'autoplay; encrypted-media; picture-in-picture'
            iframe.allowFullscreen = true
            iframe.style.cssText =
                'width: 100%; height: 100%; min-height: 150px; border: none; border-radius: 8px'

            const info = { currentTime: 0, duration: 0 }
            const post = (message: object) =>
                iframe.contentWindow?.postMessage(
                    JSON.stringify(message),
                    ORIGIN,
                )
            const command = (func: string, ...args: unknown[]) =>
                post({ event: 'command', func, args })

            const onMessage = ({ source, origin, data }: MessageEvent) => {
                if (!iframe.isConnected) {
                    window.removeEventListener('message', onMessage)
                    return
                }
                if (source !== iframe.contentWindow || origin !== ORIGIN) {
                    return
                }
                clearInterval(asking)
                // Only what changed is sent, as the video plays
                Object.assign(info, JSON.parse(data).info)
            }

            const player: YoutubePlayer = {
                playVideo: () => command('playVideo'),
                pauseVideo: () => command('pauseVideo'),
                seekTo: (seconds, allowSeekAhead) =>
                    command('seekTo', Number(seconds), allowSeekAhead ?? true),
                getCurrentTime: () => info.currentTime,
                getDuration: () => info.duration,
                getVideoUrl: () => `${ORIGIN}/watch?v=${videoId}`,
            }

            window.addEventListener('message', onMessage)
            // The player reports nothing until asked to, and does not say when
            // it can hear that: so ask until it answers, as YouTube's script does
            let asking: ReturnType<typeof setInterval>
            iframe.addEventListener('load', () => {
                let asked = 0
                clearInterval(asking)
                asking = setInterval(() => {
                    if (++asked > 40 || !iframe.isConnected) {
                        clearInterval(asking)
                    }
                    post({
                        event: 'listening',
                        id: elementId,
                        channel: 'widget',
                    })
                }, 250)
            })
            document.getElementById(elementId).replaceWith(iframe)
            return player
        },
    }
}
