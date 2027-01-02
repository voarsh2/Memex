import { YoutubePlayer, YoutubeServiceOptions } from './types'

const ORIGIN = 'https://www.youtube.com'

/**
 * For where YouTube's player script may not be run, like an extension's pages:
 * shows the embedded player and talks to it with the messages that script sends
 */
export function createEmbedYoutubeServiceOptions(): YoutubeServiceOptions {
    return {
        async createYoutubePlayer(elementId, { videoId, events }) {
            const iframe = document.createElement('iframe')
            iframe.id = elementId
            iframe.src = `${ORIGIN}/embed/${videoId}?enablejsapi=1`
            iframe.allow = 'autoplay; encrypted-media; picture-in-picture'
            iframe.allowFullscreen = true
            iframe.style.cssText =
                'width: 100%; height: 100%; min-height: 150px; border: none; border-radius: 8px'

            const info = { currentTime: 0, duration: 0, playerState: -1 }
            let ready = false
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
                let message: any
                try {
                    message = typeof data === 'string' ? JSON.parse(data) : data
                } catch {
                    return
                }
                if (!message || typeof message !== 'object') return
                const oldState = info.playerState
                if (message.info && typeof message.info === 'object') {
                    Object.assign(info, message.info)
                }
                if (message.event === 'onReady' || message.event === 'initialDelivery' || message.event === 'infoDelivery') {
                    clearInterval(asking)
                    if (!ready) {
                        ready = true
                        command('addEventListener', 'onStateChange')
                        void events?.onReady?.({ target: player })
                    }
                }
                if (message.event === 'onStateChange') {
                    info.playerState = message.info
                }
                if (oldState !== info.playerState) {
                    void events?.onStateChange?.({ target: player, data: info.playerState })
                }
            }

            const player: YoutubePlayer = {
                cueVideoById: (video) => command('cueVideoById', video),
                playVideo: () => command('playVideo'),
                pauseVideo: () => command('pauseVideo'),
                seekTo: (seconds, allowSeekAhead) =>
                    command('seekTo', Number(seconds), allowSeekAhead ?? true),
                getCurrentTime: () => info.currentTime,
                getDuration: () => info.duration,
                getPlayerState: () => info.playerState,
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
