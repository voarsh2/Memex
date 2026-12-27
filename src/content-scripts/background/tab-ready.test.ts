import {
    announceTabClosed,
    announceTabReady,
    whenTabReady,
} from './tab-ready'

const mockPing = jest.fn()
jest.mock('src/util/webextensionRPC', () => ({
    runInTab: () => ({ confirmTabScriptLoaded: mockPing }),
}))

const settled = async (promise: Promise<void>) => {
    let done = false
    promise.then(() => (done = true))
    await new Promise((resolve) => setImmediate(resolve))
    return done
}

describe('waiting for a tab', () => {
    it('is over at once when its script already answers', async () => {
        mockPing.mockResolvedValue(undefined)

        expect(await settled(whenTabReady(1))).toBe(true)
    })

    it('lasts until the script of that tab announces itself', async () => {
        mockPing.mockRejectedValue(new Error('Receiving end does not exist'))
        const ready = whenTabReady(2)

        announceTabReady(3)
        expect(await settled(ready)).toBe(false)

        announceTabReady(2)
        expect(await settled(ready)).toBe(true)
    })

    it('fails when the tab is closed first', async () => {
        mockPing.mockRejectedValue(new Error('Receiving end does not exist'))
        const ready = whenTabReady(4)

        announceTabClosed(4)
        await expect(ready).rejects.toThrow('closed')
    })
})
