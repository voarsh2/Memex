// setupJest replaces the global Blob with an empty class
import { Blob } from 'buffer'
import { PageVersionsBackground } from './background'

// Jest runs in Node, which has no FileReader
jest.mock('@worldbrain/memex-common/ts/utils/blob-to-data-url', () => ({
    blobToDataUrl: async (blob: Blob) => blob.text(),
}))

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

describe('a saved page whose text has changed', () => {
    const url = 'https://memex.test/page'

    async function visit(decision: { keep: boolean; note?: string }) {
        const previous = {
            id: 'before',
            normalizedUrl: 'memex.test/page',
            capturedAt: new Date(1),
            text: 'Old.',
        }
        const passed: string[] = []
        const added: any[] = []
        const worthKeeping = jest.fn(async (_change: any) => decision)
        const background = new PageVersionsBackground({
            storage: {
                getLatestPageVersion: async () => previous,
                getPageVersions: async () => [previous],
                getPageVersion: async () => null,
            } as any,
            captureTab: async () => ({ title: 'Page', text: 'New.' }) as any,
            getLoadId: async () => 'load',
            isSaved: async () => true,
            worthKeeping,
            passedOver: {
                at: async () => undefined,
                add: async (page) => passed.push(page),
            },
        })
        // Standing in for the packing and storing of the copy
        ;(background as any).keep = async (...args: any[]) => added.push(args)
        await background.visited(1, url)
        await background.archiving
        expect(worthKeeping).toHaveBeenCalledWith({
            url,
            title: 'Page',
            before: 'Old.',
            after: 'New.',
        })
        return { passed, added }
    }

    it('is copied, with the reason, when worth keeping', async () => {
        const { passed, added } = await visit({ keep: true, note: 'Now new' })
        expect(added.length).toBe(1)
        expect(added[0][5].note).toBe('Now new')
        expect(passed).toEqual([])
    })

    it('is otherwise not copied, and left for a while', async () => {
        const { passed, added } = await visit({ keep: false })
        expect(added).toEqual([])
        expect(passed).toEqual(['memex.test/page'])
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
            remote: {
                download: jest.fn(async () => null),
                ...remote,
            } as any,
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

    const nothingLost = { failures: [], unavailable: [] }

    it('brings the copies back before removing anything', async () => {
        const archive = new Blob(['page'])
        const { background, putPageVersion } = setup(
            jest.fn(async () => archive),
        )
        const remove = jest.fn(async () => {
            expect(putPageVersion).toHaveBeenCalledWith({
                id: 'only-there',
                title: 'Herons',
                archive,
                pending: 1,
            })
        })
        await background.keepServerCopies(remove)
        expect(remove).toHaveBeenCalledWith(nothingLost)
    })

    it('holds uploads until the removal is done', async () => {
        const { background } = setup(jest.fn(async () => new Blob(['page'])))
        const again = jest.fn(async () => {})
        await background.keepServerCopies(async () => {
            await expect(background.keepServerCopies(again)).rejects.toThrow(
                'already being brought back',
            )
        })
        await background.keepServerCopies(again)
        expect(again).toHaveBeenCalledTimes(1)
    })

    it('reports every copy it could not bring back', async () => {
        const { background } = setup(
            jest.fn(async () => {
                throw new Error('offline')
            }),
        )
        const remove = jest.fn(async () => {})
        await background.keepServerCopies(remove)
        expect(remove).toHaveBeenCalledWith({
            ...nothingLost,
            failures: [{ assetId: 'only-there', error: 'offline' }],
        })
    })
})

const copy = (id: string, extra: object = {}) => ({
    id,
    normalizedUrl: 'site.com/a',
    textHash: id,
    capturedAt: new Date(),
    title: id,
    text: id,
    pending: 0 as const,
    ...extra,
})

/** A device holding the copies given, and what it asks of the server */
function device(copies: any[], remote: object = {}) {
    const here = new Map<string, any>(copies.map((c) => [c.id, c]))
    const background = new PageVersionsBackground({
        storage: {
            getAllPageVersions: async () => [...here.values()],
            getPendingPageVersions: async () =>
                [...here.values()].filter((c) => c.pending),
            getPageVersion: async (id: string) => here.get(id) ?? null,
            putPageVersion: async (c: any) => here.set(c.id, c),
            setPageVersionArchive: async (change: any) =>
                here.set(change.id, { ...here.get(change.id), ...change }),
            deletePageVersion: async (id: string) => here.delete(id),
        } as any,
        captureTab: jest.fn(),
        getLoadId: async () => 'load',
        remote: {
            ids: async () => [...here.keys()],
            byId: async (ids: string[]) => ids.map((id) => copy(id)),
            deletedIds: async () => [],
            download: async () => null,
            ...remote,
        } as any,
    })
    return { background, here, ids: () => [...here.keys()].sort() }
}

describe('page archive storage', () => {
    const DECEMBER = new Date('2026-12-01T00:00:00Z')
    const old = (archive: any) =>
        copy('old', { capturedAt: new Date('2026-11-01T00:00:00Z'), archive })
    const recent = (archive: any) =>
        copy('recent', {
            capturedAt: new Date('2026-12-30T00:00:00Z'),
            archive,
        })

    it('retains an archive after uploading it', async () => {
        const archive = new Blob(['page'])
        const { background, here } = device(
            [copy('new', { pending: 1, archive })],
            { upload: async () => true },
        )

        await background.uploadPending()

        expect(here.get('new')).toMatchObject({ pending: 0, archive })
    })

    it('fetches only those captured since the cutoff, all without one', async () => {
        const download = jest.fn(async () => new Blob(['archive']))
        const { background } = device([recent(null), old(null)], { download })

        await background.pullCopies({ archiveSince: DECEMBER })
        expect(download.mock.calls).toEqual([['recent']])

        await background.pullCopies()
        expect(download.mock.calls).toEqual([['recent'], ['old']])
    })

    it.each([
        ['removes', 'the same', async () => new Blob(['local'])],
        ['keeps', 'longer', async () => new Blob(['local-and-more'])],
        [
            'keeps',
            'unreachable',
            async () => {
                throw new Error('offline')
            },
        ],
    ])(
        '%s an old one when the server copy is %s',
        async (does, _, download) => {
            const { background, here } = device([old(new Blob(['local']))], {
                download,
            })
            const warn = jest
                .spyOn(console, 'warn')
                .mockImplementation(() => {})

            await background.pullCopies({ archiveSince: DECEMBER })

            expect(!here.get('old').archive).toBe(does === 'removes')
            warn.mockRestore()
        },
    )
})

describe('Copies made on other devices', () => {
    const synced = (there: string[] | null, deleted: string[]) =>
        device(
            [
                copy('sent'),
                copy('deleted-elsewhere', { archive: new Blob(['archive']) }),
                copy('waiting', { pending: 1 }),
                copy('brought-back', { archive: new Blob(['archive']) }),
            ],
            {
                ids: async () => there,
                deletedIds: async (ids: string[]) =>
                    ids.filter((id) => deleted.includes(id)),
            },
        )

    it('keeps the text of each here, and drops those deleted elsewhere', async () => {
        const { background, ids } = synced(
            ['sent', 'made-elsewhere'],
            ['deleted-elsewhere'],
        )

        await background.pullCopies()

        expect(ids()).toEqual([
            'brought-back',
            'made-elsewhere',
            'sent',
            'waiting',
        ])
    })

    it('keeps those a server lacks without having deleted them', async () => {
        // As after it was reset or restored
        const { background, ids } = synced([], [])

        await background.pullCopies()

        expect(ids()).toContain('sent')
        expect(ids()).toContain('deleted-elsewhere')
    })

    it('leaves all as it is when the server cannot be asked', async () => {
        const { background, ids } = synced(null, ['deleted-elsewhere'])
        const before = ids()

        await background.pullCopies()

        expect(ids()).toEqual(before)
    })

    it('fetches the archive of a newly discovered copy', async () => {
        const archive = new Blob(['new archive'])
        const { background, here } = device([], {
            ids: async () => ['new'],
            download: async () => archive,
        })

        await background.pullCopies()

        expect(here.get('new')).toMatchObject({ archive, pending: 0 })
    })

    it('asks again for an archive the server did not give before', async () => {
        const archive = new Blob(['retried archive'])
        const download = jest
            .fn()
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce(archive)
        const { background, here } = device([copy('existing')], { download })

        await background.pullCopies()
        expect(here.get('existing').archive).toBeUndefined()

        await background.pullCopies()
        expect(here.get('existing').archive).toBe(archive)
    })

    it('opens a removed archive and keeps it again', async () => {
        const archive = new Blob(['opened archive'])
        const { background, here } = device(
            [copy('existing', { archive: null })],
            { download: async () => archive },
        )

        expect(await background.getPageArchive({ id: 'existing' })).toBe(
            'opened archive',
        )
        expect(here.get('existing').archive).toBe(archive)
    })
})
