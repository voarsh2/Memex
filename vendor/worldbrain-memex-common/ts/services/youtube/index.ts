import {
    YoutubePlayer,
    YoutubePlayerOptions,
    YoutubeServiceOptions,
} from './types'

export class YoutubeService {
    _playersLoading: { [elementId: string]: Promise<void> } = {}
    _players: { [elementId: string]: YoutubePlayer } = {}

    constructor(public options: YoutubeServiceOptions) {}

    getPlayerByElementId(elementId: string) {
        return this._players[elementId]
    }

    async createYoutubePlayer(
        elementId: string,
        options: YoutubePlayerOptions,
    ): Promise<YoutubePlayer> {
        if (this._playersLoading[elementId]) {
            await this._playersLoading[elementId]
            if (
                document
                    .getElementById(elementId)
                    ?.tagName.toLocaleLowerCase() === 'iframe'
            ) {
                return this._players[elementId]
            } else {
                this.unregisterYoutubePlayer(elementId)
            }
        }

        const loading = (this._playersLoading[elementId] = (async () => {
            const player = await this.options.createYoutubePlayer(
                elementId,
                options,
            )
            this._players[elementId] = player
        })())
        await loading
        return this._players[elementId]
    }

    unregisterYoutubePlayer(elementId: string) {
        delete this._players[elementId]
        delete this._playersLoading[elementId]
    }

    async playExclusively(elementId: string) {
        for (const player of Object.values(this._players)) {
            player.pauseVideo()
        }
        this._players[elementId]?.playVideo?.()
    }
}
