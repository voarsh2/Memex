import expect from 'expect'
// setupJest replaces the global Blob with an empty class
import { Blob as NodeBlob } from 'buffer'
import { LocationSchemeType } from '@worldbrain/memex-common/ts/personal-cloud/storage/types'
import { ServerError } from '@worldbrain/memex-common/ts/sync-server/client'
import { PDFBackground } from '.'

jest.mock('src/util/webextensionRPC', () => ({
    runInTab: () => ({
        setPdfUploadState: async () => {},
        getObjectUrlForPdf: async () => ({ objectUrl: 'blob:pdf' }),
    }),
}))

// Jest runs in Node, which has no FileReader
jest.mock('@worldbrain/memex-common/ts/utils/blob-to-data-url', () => ({
    blobToDataUrl: async (blob: Blob) =>
        Buffer.from(await blob.arrayBuffer()).toString(),
}))

const NOW = Date.parse('2026-12-30T00:00:00Z')
const LAST_MONTH = new Date('2026-11-01T00:00:00Z')
const LAST_WEEK = new Date('2026-12-20T00:00:00Z')
const KEEP_A_MONTH = { mode: 'recent', days: 30 } as const

const blob = (text: string) =>
    new NodeBlob([text], { type: 'application/pdf' }) as any as Blob
const textOf = async (file: Blob) =>
    Buffer.from(await file.arrayBuffer()).toString()

const upload = (uploadId: string, status = 'uploaded') => ({
    locationScheme: LocationSchemeType.UploadStorage,
    location: uploadId,
    normalizedUrl: `${uploadId}.pdf`,
    status,
})

type File = { content?: Blob | null; capturedAt?: Date; refused?: boolean }

/** A device with what is given on it, and a server */
function setup(
    given: {
        locators?: any[]
        files?: { [uploadId: string]: File }
        server?: { [uploadId: string]: Blob }
        deletedPages?: string[]
        /** What the address of a web PDF, or the tab showing one, holds */
        web?: () => string
    } = {},
) {
    const state = {
        signedIn: true,
        locators: given.locators ?? [],
        files: new Map(Object.entries(given.files ?? {})),
        server: new Map(Object.entries(given.server ?? {})),
        sent: [] as string[],
        fetched: [] as string[],
    }
    const locatorsOf = async (normalizedUrl: string) =>
        state.locators.filter((l) => l.normalizedUrl === normalizedUrl)
    const pdf = new PDFBackground({
        manifestVersion: '3',
        generateUploadId: () => 'new-upload',
        getNow: () => NOW,
        fetch: async (url: string) => {
            state.fetched.push(url)
            const file = state.server.get(url) ?? blob(given.web?.() ?? '')
            return { ok: true, blob: async () => file }
        },
        pageStorage: {
            findAllLocators: async () => state.locators,
            findLocatorsByNormalizedUrl: locatorsOf,
            findLocatorsByLocation: async () => [],
            pageExists: async (url: string) =>
                !given.deletedPages?.includes(url),
            storeLocators: async ({ locators }) =>
                state.locators.push(...locators),
            updateLocatorStatus: async ({ normalizedUrl, status }) => {
                for (const locator of await locatorsOf(normalizedUrl)) {
                    locator.status = status
                }
            },
        },
        persistentStorage: {
            findPdfFile: async (id: string) => state.files.get(id) ?? null,
            getAllPdfFiles: async () =>
                [...state.files].map(([uploadId, file]) => ({
                    uploadId,
                    ...file,
                })),
            storePdfFile: async (id: string, content: Blob, at?: number) => {
                state.files.set(id, { content, capturedAt: new Date(at!) })
            },
            unloadPdfFile: async (id: string) => {
                state.files.get(id)!.content = null
            },
            removePdfFile: async (id: string) => void state.files.delete(id),
            setPdfFileRefused: async (id: string, refused: boolean) => {
                Object.assign(state.files.get(id) ?? {}, { refused })
            },
        },
        notify: () => {},
        pdfUploads: {
            getUploadToken: async ({ uploadId }) =>
                state.signedIn
                    ? { error: null, token: uploadId }
                    : { error: 'not-authenticated' },
            uploadPdfContent: async ({ token, content }) => {
                state.sent.push(token)
                state.server.set(token, content as Blob)
                return { error: null }
            },
            // The fake fetch takes an upload ID as its link
            getDownloadToken: async ({ uploadId }) =>
                state.server.has(uploadId)
                    ? { error: null, token: uploadId, url: uploadId }
                    : { error: 'id-does-not-exist' },
        },
    } as any)

    const save = async (fullUrl: string, normalizedUrl: string) => {
        await pdf.handlePagePut({
            identifier: { normalizedUrl, fullUrl },
            isNew: true,
            isPdf: true,
            isLocalPdf: fullUrl.startsWith('file:'),
            tabId: 1,
        })
        await new Promise((resolve) => setTimeout(resolve, 10))
    }
    return { pdf, state, save }
}

let warn: jest.SpyInstance
beforeEach(() => {
    warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => warn.mockRestore())

describe('PDFs saved from disk', () => {
    it('are kept here, and sent when saved again if that failed', async () => {
        const { state, save } = setup({ web: () => '%PDF-local' })
        state.signedIn = false

        await save('file:///a.pdf', 'a.pdf')

        expect(await textOf(state.files.get('new-upload')!.content!)).toBe(
            '%PDF-local',
        )
        expect(state.locators.map((l) => l.status)).toEqual(['uploading'])

        state.signedIn = true
        await save('file:///a.pdf', 'a.pdf')
        await save('file:///a.pdf', 'a.pdf')

        expect(state.sent).toEqual(['new-upload'])
        expect(state.locators.map((l) => l.status)).toEqual(['uploaded'])
    })
})

describe('PDFs from the web', () => {
    it('are fetched from their address, and only kept if they are PDFs', async () => {
        const web = 'https://memex.test/paper.pdf'
        let body = '<html>sign in</html>'
        const { state, save } = setup({
            locators: [
                {
                    locationScheme: 'normalized-url-v1',
                    normalizedUrl: 'a.pdf',
                    originalLocation: web,
                },
            ],
            web: () => body,
        })

        await save(web, 'a.pdf')
        expect(state.sent).toEqual([])
        expect(state.files.size).toBe(0)

        body = '%PDF-1.7 the paper'
        await save(web, 'a.pdf')
        await save(web, 'a.pdf')

        expect(state.fetched).toEqual([web, web])
        expect(await textOf(state.server.get('new-upload')!)).toBe(body)
        expect(state.locators[1].status).toBe('uploaded')
    })
})

describe('uploading what this device holds', () => {
    const given = () => ({
        locators: [
            upload('sent'),
            upload('failed', 'uploading'),
            upload('deleted', 'uploading'),
        ],
        files: Object.fromEntries(
            ['sent', 'failed', 'deleted', 'unnamed'].map((id) => [
                id,
                { content: blob('%PDF-') },
            ]),
        ),
        deletedPages: ['deleted.pdf'],
    })

    it('sends all of it to a new account', async () => {
        const { pdf, state } = setup(given())

        await pdf.local.markUnsent()
        await pdf.local.uploadToAccount()

        expect(state.sent).toEqual(['sent', 'failed'])
    })

    it('retries only failed uploads, and drops files of deleted pages', async () => {
        const { pdf, state } = setup(given())

        await pdf.local.uploadToAccount()
        await pdf.local.uploadToAccount()

        expect(state.sent).toEqual(['failed'])
        expect([...state.files.keys()]).toEqual(['sent', 'failed'])
    })
})

describe('a PDF the server will not take', () => {
    it('is not sent again, until a new account is to have it', async () => {
        const { pdf, state } = setup({
            locators: [upload('big', 'uploading')],
            files: { big: { content: blob('%PDF-') } },
        })
        let attempts = 0
        ;(pdf.local as any).deps.pdfUploads.uploadPdfContent = async () => {
            attempts++
            throw new ServerError('Too large', 400, '', '{"statusCode":"413"}')
        }

        await pdf.local.uploadToAccount()
        await pdf.local.uploadToAccount()
        expect(attempts).toBe(1)

        await pdf.local.markUnsent()
        await pdf.local.uploadToAccount()
        expect(attempts).toBe(2)
        expect(state.files.get('big')!.content).toBeTruthy()
    })
})

describe('keeping recent PDFs only', () => {
    it('does not fetch one uploaded before the period', async () => {
        const { pdf, state } = setup({
            locators: [{ ...upload('one'), lastVisited: +LAST_MONTH }],
            server: { one: blob('%PDF-') },
        })

        await pdf.local.applyRetention({ mode: 'recent', days: 7 })

        expect(state.fetched).toEqual([])
    })

    const run = async (file: File, served?: string) => {
        const { pdf, state } = setup({
            locators: [upload('one')],
            files: { one: file },
            server: served ? { one: blob(served) } : {},
        })
        await pdf.local.applyRetention(KEEP_A_MONTH)
        return { state, file: state.files.get('one')! }
    }

    it('removes an old one which the server holds', async () => {
        const { file } = await run(
            { content: blob('%PDF-old'), capturedAt: LAST_MONTH },
            '%PDF-old',
        )
        expect(file.content).toBeNull()
    })

    it('keeps an old one which the server lacks, or holds differently', async () => {
        for (const served of [undefined, '%PDF-new']) {
            const { file } = await run(
                { content: blob('%PDF-old'), capturedAt: LAST_MONTH },
                served,
            )
            expect(file.content).toBeTruthy()
        }
    })

    it('keeps a recent one', async () => {
        const { file, state } = await run(
            { content: blob('%PDF-new'), capturedAt: LAST_WEEK },
            '%PDF-new',
        )
        expect(file.content).toBeTruthy()
        expect(state.fetched).toEqual([])
    })

    it('does not fetch a removed old one again', async () => {
        const { state } = await run(
            { content: null, capturedAt: LAST_MONTH },
            '%PDF-old',
        )
        expect(state.fetched).toEqual([])
    })

    it('fetches one never held here, dating it from now', async () => {
        const { pdf, state } = setup({
            locators: [upload('one')],
            server: { one: blob('%PDF-') },
        })

        await pdf.local.applyRetention(KEEP_A_MONTH)

        expect(state.files.get('one')!.capturedAt).toEqual(new Date(NOW))
    })
})

describe('opening a PDF whose address does not load', () => {
    const open = 'https://memex.cloud/ct/x.pdf?upload_id=one'

    it('gives the file held here, though the server copy is gone', async () => {
        const { pdf } = setup({
            files: { one: { content: blob('%PDF-local') } },
        })

        await expect(pdf.getStoredCopyUrl(open)).resolves.toBe('%PDF-local')
    })

    it('fetches and keeps a removed one, with its capture date', async () => {
        const { pdf, state } = setup({
            locators: [upload('one')],
            files: { one: { content: null, capturedAt: LAST_MONTH } },
            server: { one: blob('%PDF-restored') },
        })

        await expect(pdf.getStoredCopyUrl('one.pdf')).resolves.toBe(
            '%PDF-restored',
        )
        expect(state.files.get('one')!.capturedAt).toEqual(LAST_MONTH)
    })

    it('leaves one too big for a message in Cache Storage', async () => {
        const big = { size: 32 * 1024 * 1024 + 1 } as Blob
        const { pdf } = setup({ files: { one: { content: big } } })
        const put = jest.fn()
        const { caches, Response } = globalThis as any
        Object.assign(globalThis, {
            caches: { open: async () => ({ put, keys: async () => [] }) },
            Response: class {},
        })

        const url = await pdf.getStoredCopyUrl(open)

        expect(url).toContain(`https://stored-pdf.invalid/${NOW}/one/`)
        expect(put).toHaveBeenCalledWith(url, expect.anything())
        Object.assign(globalThis, { caches, Response })
    })
})
