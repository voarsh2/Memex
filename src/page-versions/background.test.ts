import { PageVersionsBackground } from './background'

const DAY = 24 * 60 * 60 * 1000

function setup(options: {
    saved: boolean
    /** Days since the page was last copied */
    copiedDaysAgo?: number
    off?: boolean
}) {
    const captureTab = jest.fn(async () => {
        throw new Error('not needed here')
    })
    const background = new PageVersionsBackground({
        storage: {
            getLatestPageVersion: async () => null,
            getPageVersions: async () =>
                options.copiedDaysAgo == null
                    ? []
                    : [
                          {
                              id: 'already',
                              capturedAt: new Date(
                                  Date.now() - options.copiedDaysAgo * DAY,
                              ),
                          },
                      ],
        } as any,
        captureTab,
        getLoadId: async () => 'load',
        isSaved: async () => options.saved,
        settings: { get: async () => (options.off ? false : null) } as any,
    })
    return { background, captureTab }
}

describe('copies taken on visiting', () => {
    const url = 'https://memex.test/page'
    beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => {}))

    it('takes one of a saved page which has none', async () => {
        const { background, captureTab } = setup({ saved: true })
        await background.visited(1, url)
        expect(captureTab).toHaveBeenCalled()
    })

    it('looks again at a page last copied over a week ago', async () => {
        const { background, captureTab } = setup({
            saved: true,
            copiedDaysAgo: 8,
        })
        await background.visited(1, url)
        expect(captureTab).toHaveBeenCalled()
    })

    it('leaves other pages alone', async () => {
        for (const options of [
            { saved: false },
            { saved: true, copiedDaysAgo: 2 },
            { saved: true, off: true },
            { saved: true, copiedDaysAgo: 30, off: true },
        ]) {
            const { background, captureTab } = setup(options)
            await background.visited(1, url)
            expect(captureTab).not.toHaveBeenCalled()
        }
    })
})

describe('copies taken on saving and highlighting', () => {
    const url = 'https://memex.test/page'
    const copies = [
        { id: 'older', capturedAt: new Date(1), text: 'Kingfishers dive.' },
        { id: 'newer', capturedAt: new Date(2), text: 'Herons stand still.' },
    ]

    function setup() {
        const captureTab = jest.fn(async () => {
            throw new Error('not needed here')
        })
        const background = new PageVersionsBackground({
            storage: {
                getLatestPageVersion: async () => copies[1],
                getPageVersions: async () => [...copies],
            } as any,
            captureTab,
            getLoadId: async () => 'load',
        })
        return { background, captureTab }
    }

    beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => {}))

    it('uses the newest copy when nothing was highlighted', async () => {
        const { background, captureTab } = setup()
        expect(await background.capture(1, url)).toEqual('newer')
        expect(captureTab).not.toHaveBeenCalled()
    })

    it('uses a copy which holds the highlighted text', async () => {
        const { background, captureTab } = setup()
        expect(await background.capture(1, url, 'kingfishers  DIVE')).toEqual(
            'older',
        )
        expect(captureTab).not.toHaveBeenCalled()
    })

    it('takes a new copy for text no copy holds', async () => {
        const { background, captureTab } = setup()
        await background.capture(1, url, 'Otters swim')
        expect(captureTab).toHaveBeenCalled()
    })
})

describe('copies which have been deleted', () => {
    const url = 'https://memex.test/page'
    const sent = { id: 'sent', capturedAt: new Date(1), pending: 0, text: 'a' }
    const here = {
        id: 'here',
        capturedAt: new Date(2),
        pending: 1,
        text: 'Herons  stand still.',
    }

    function setup(remote: Partial<Record<string, jest.Mock>>) {
        const deletePageVersion = jest.fn(async () => {})
        const background = new PageVersionsBackground({
            storage: {
                getPageVersions: async () => [here, sent],
                getPageVersion: async (id: string) =>
                    [here, sent].find((copy) => copy.id === id),
                deletePageVersion,
            } as any,
            captureTab: jest.fn(),
            getLoadId: async () => 'load',
            remote: remote as any,
        })
        const ids = async () =>
            (await background.listPageVersions(url)).map(({ id }) => id)
        return { background, deletePageVersion, ids }
    }

    it('leaves out one deleted from the server elsewhere', async () => {
        const { ids } = setup({ list: jest.fn(async () => []) })
        expect(await ids()).toEqual(['here'])
    })

    it('lists what this device knows of when signed out', async () => {
        const { ids } = setup({ list: jest.fn(async () => null) })
        expect(await ids()).toEqual(['here', 'sent'])
    })

    it('finds the copy which holds a passage', async () => {
        const { background } = setup({ list: jest.fn(async () => []) })
        expect(
            await background.findPageCopy({ url, quote: 'herons stand' }),
        ).toMatchObject({ id: 'here' })
        expect(
            await background.findPageCopy({ url, quote: 'otters' }),
        ).toBeNull()
    })

    it('keeps a sent copy it cannot ask the server to delete', async () => {
        const { background, deletePageVersion } = setup({
            remove: jest.fn(async () => false),
        })
        await expect(background.deletePageVersion('sent')).rejects.toThrow()
        expect(deletePageVersion).not.toHaveBeenCalled()
        await background.deletePageVersion('here')
        expect(deletePageVersion).toHaveBeenCalledWith('here')
    })
})

describe('keeping what the server holds before it is deleted', () => {
    function setup(download: jest.Mock) {
        const putPageVersion = jest.fn(async () => {})
        const background = new PageVersionsBackground({
            storage: {
                getPageVersion: async () => null,
                getPendingPageVersions: jest.fn(async () => []),
                putPageVersion,
            } as any,
            captureTab: jest.fn(),
            getLoadId: async () => 'load',
            remote: {
                listAll: async () => [{ id: 'only-there', title: 'Herons' }],
                download,
            } as any,
        })
        return { background, putPageVersion }
    }

    it('brings the copies back before removing anything', async () => {
        const archive = new Blob(['page'])
        const { background, putPageVersion } = setup(
            jest.fn(async () => archive),
        )
        await background.keepServerCopies(async () => {
            expect(putPageVersion).toHaveBeenCalledWith({
                id: 'only-there',
                title: 'Herons',
                archive,
                pending: 1,
            })
        })
        expect(putPageVersion).toHaveBeenCalled()
    })

    it('removes nothing if a copy cannot be downloaded', async () => {
        const { background } = setup(
            jest.fn(async () => {
                throw new Error('offline')
            }),
        )
        const remove = jest.fn(async () => {})
        await expect(background.keepServerCopies(remove)).rejects.toThrow(
            'offline',
        )
        expect(remove).not.toHaveBeenCalled()
    })
})
