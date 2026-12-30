/**
 * @jest-environment jsdom
 */
import { YoutubeService } from '@worldbrain/memex-common/ts/services/youtube'
import { createEmbedYoutubeServiceOptions } from '@worldbrain/memex-common/ts/services/youtube/embed'

async function setup() {
    document.body.innerHTML = '<div id="player"></div>'
    const service = new YoutubeService(createEmbedYoutubeServiceOptions())
    const player: any = await service.createYoutubePlayer('player', {
        videoId: 'abc',
        width: '',
        height: '',
    })
    const iframe = document.getElementById('player') as HTMLIFrameElement
    const sent: any[] = []
    iframe.contentWindow.postMessage = ((data: string) =>
        sent.push(JSON.parse(data))) as any
    const receive = (info: object, origin = 'https://www.youtube.com') =>
        window.dispatchEvent(
            new MessageEvent('message', {
                origin,
                source: iframe.contentWindow,
                data: JSON.stringify({ event: 'infoDelivery', info }),
            }),
        )
    return { service, player, iframe, sent, receive }
}

describe('embedded YouTube player', () => {
    it('shows the video in place of the element', async () => {
        const { iframe, player } = await setup()
        expect(iframe.tagName).toEqual('IFRAME')
        expect(iframe.src).toEqual(
            'https://www.youtube.com/embed/abc?enablejsapi=1',
        )
        expect(player.getVideoUrl()).toEqual(
            'https://www.youtube.com/watch?v=abc',
        )
    })

    it('knows the time the player reports, keeping what was not resent', async () => {
        const { player, receive } = await setup()
        receive({ currentTime: 12.5, duration: 60 })
        receive({ currentTime: 13 })
        receive({ currentTime: 99 }, 'https://elsewhere.test')
        expect(player.getCurrentTime()).toEqual(13)
        expect(player.getDuration()).toEqual(60)
    })

    it('asks the player to seek', async () => {
        const { player, sent } = await setup()
        player.seekTo('42', true)
        expect(sent).toEqual([
            { event: 'command', func: 'seekTo', args: [42, true] },
        ])
    })

    it('asks the player to report until it answers', async () => {
        jest.useFakeTimers()
        const { iframe, sent, receive } = await setup()
        iframe.dispatchEvent(new Event('load'))
        jest.advanceTimersByTime(600)
        expect(sent).toEqual(
            Array(2).fill({
                event: 'listening',
                id: 'player',
                channel: 'widget',
            }),
        )
        receive({})
        jest.advanceTimersByTime(600)
        expect(sent.length).toEqual(2)
        jest.useRealTimers()
    })
})
