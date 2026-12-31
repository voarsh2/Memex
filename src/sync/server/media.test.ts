import { FileDownloads } from './files'

const PATH = 'user-1/pdf/upload-1'
const CAPTURED = Date.parse('2026-11-01T00:00:00Z')

/** Downloads with one PDF noted to be fetched */
function setup(
    given: {
        pdfs?: object
        /** Pages which remain of those the PDF is of */
        pages?: number
        client?: object
        storage?: (name: string) => object
        persistent?: (name: string) => object
    } = {},
) {
    const access = {
        token: 'token',
        userId: 'user-1',
        client: { server: { url: 'http://localhost:54321' }, ...given.client },
    } as any
    const noted = {
        consumer: `file:${PATH}`,
        key: {
            key: ['pdf', 'upload-1'],
            data: { path: PATH, capturedAt: CAPTURED },
        },
    }
    const acknowledged = jest.fn(async () => {})
    const emit = jest.fn()
    const store = jest.fn(async () => {})
    const pdfs = {
        find: async () => null,
        read: async () => null,
        skipOld: async () => false,
        store,
        ...given.pdfs,
    } as any
    const pages = {
        findObjects: async () => [{ normalizedUrl: 'a.pdf' }],
        countObjects: async () => given.pages ?? 1,
    }
    const files = new FileDownloads({
        auth: { getAccess: async () => access } as any,
        events: { emit },
        now: Date.now,
        checkpoints: () =>
            ({
                where: () => ({
                    startsWith: () => ({ toArray: async () => [noted] }),
                }),
                delete: acknowledged,
            }) as any,
        getStorageManager: () =>
            ({ collection: given.storage ?? (() => pages) }) as any,
        getPersistentStorageManager: () =>
            ({ collection: given.persistent }) as any,
        getPdfs: () => pdfs,
        prefix: () => 'file:',
    })
    const download = async () => {
        for await (const _update of files.download(access)) {
        }
        expect(acknowledged).toHaveBeenCalled()
    }
    return { files, download, emit, store }
}

describe('media download persistence', () => {
    it('stores a PDF under its upload ID, with its capture date', async () => {
        const content = new Blob()
        const { download, store } = setup({
            pdfs: { read: async () => content },
        })

        await download()

        expect(store).toHaveBeenCalledWith('upload-1', content, CAPTURED)
    })

    it('reports and acknowledges a missing server PDF', async () => {
        const { download, emit } = setup()

        await download()

        expect(emit).toHaveBeenCalledWith('fileUnavailable', {
            key: ['pdf', 'upload-1'],
            error: 'File pdf:upload-1 is not available on the server',
        })
    })

    it('says nothing of a missing PDF whose page was deleted', async () => {
        const { download, emit } = setup({ pages: 0 })

        await download()

        expect(emit).not.toHaveBeenCalledWith(
            'fileUnavailable',
            expect.anything(),
        )
    })

    it('does not fetch a PDF which was removed to save space', async () => {
        const read = jest.fn()
        const { download } = setup({
            pdfs: { find: async () => ({ content: null }), read },
        })

        await download()

        expect(read).not.toHaveBeenCalled()
    })

    it('reports a file skipped while another account was signed in', async () => {
        const rows = [{ key: ['pdf', 'upload-1'], data: { path: PATH } }]
        const { files } = setup({ client: { files: async () => rows } })
        const auth = files['deps'].auth
        const own = await auth.getAccess()
        jest.spyOn(auth, 'getAccess')
            .mockResolvedValueOnce(own)
            .mockResolvedValueOnce({ ...own!, userId: 'someone-else' })

        await expect(files.ensureAllLocal()).resolves.toMatchObject({
            failures: [{ assetId: 'pdf:upload-1' }],
        })
    })

    it('preserves every missing server file into its local store', async () => {
        const pdf = new Blob()
        const html = { text: async () => '<p>page</p>' }
        const rows = [
            ['pdf', 'upload-1'],
            ['favIcon', 'site.test'],
            ['htmlBody', 'site.test/page'],
        ].map((key) => ({ key, data: { path: key.join('/') } }))
        const created: any[] = []
        const empty = () => ({
            findObject: async () => null,
            createObject: async (value: object) => void created.push(value),
        })
        const { files, store } = setup({
            pdfs: { read: async () => pdf },
            client: {
                files: async () => rows,
                download: async (_token: string, path: string) =>
                    path.startsWith('htmlBody') ? html : pdf,
            },
            storage: empty,
            persistent: empty,
        })

        await expect(files.ensureAllLocal()).resolves.toEqual({
            failures: [],
            unavailable: [],
        })
        expect(store).toHaveBeenCalledWith('upload-1', pdf, undefined)
        expect(created).toEqual([
            { hostname: 'site.test', favIcon: pdf },
            {
                normalizedUrl: 'site.test/page',
                storedContentType: 'htmlBody',
                content: '<p>page</p>',
            },
        ])
    })
})
