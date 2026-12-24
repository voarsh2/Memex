import { YoutubeServiceOptions } from './types'

export function createYoutubeServiceOptions(): YoutubeServiceOptions {
    let scriptInjected: Promise<void> | null = null
    const injectYoutubeScript: YoutubeServiceOptions['injectYoutubeScript'] = async () => {
        if (scriptInjected) {
            return scriptInjected
        }
        scriptInjected = new Promise((resolve) => {
            ;(globalThis as any)['onYouTubeIframeAPIReady'] = () => {
                resolve()
            }
        })
        const tag = document.createElement('script')
        tag.src = 'https://www.youtube.com/iframe_api'
        document.body.prepend(tag)
        return scriptInjected
    }
    return {
        injectYoutubeScript,
        async createYoutubePlayer(elementId, options) {
            await injectYoutubeScript()
            const yt = (globalThis as any)['YT']
            return new yt.Player(elementId, options)
        },
    }
}
