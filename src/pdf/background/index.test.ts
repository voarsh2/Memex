import expect from 'expect'
import { PDFBackground } from '.'
import {
    signToken,
    verifyToken,
} from '@worldbrain/memex-common/ts/utils/secure-tokens'
import { setupBackgroundIntegrationTest } from 'src/tests/background-integration-tests'

jest.mock('src/util/webextensionRPC', () => ({
    runInTab: () => ({
        setPdfUploadState: async () => {},
        getObjectUrlForPdf: async () => ({ objectUrl: 'blob:pdf' }),
    }),
}))

describe('PDF uploads', () => {
    it('should work', async () => {
        // const setup = await setupBackgroundIntegrationTest()
        const token = await signToken({
            data: { bla: 'test' },
            secret: new TextEncoder().encode('blabla'),
            expiration: '2s',
        })
        await verifyToken({ token, secret: new TextEncoder().encode('blab') })
    })
})

describe('PDF uploads which fail', () => {
    it('leave the save alone, and are sent when it is saved again', async () => {
        const locators: any[] = []
        let signedIn = false
        const sent: string[] = []
        const pdf = new PDFBackground({
            manifestVersion: '3',
            generateUploadId: () => 'upload-1',
            getNow: () => 1,
            fetch: async () => ({ blob: async () => 'file' }),
            pageStorage: {
                findLocatorsByNormalizedUrl: async () => locators,
                storeLocators: async (args) => locators.push(...args.locators),
                updateLocatorStatus: async (args) => {
                    locators[0].status = args.status
                },
            },
            pdfUploads: {
                getUploadToken: async ({ uploadId }) =>
                    signedIn
                        ? { error: null, token: uploadId }
                        : { error: 'not-authenticated' },
                uploadPdfContent: async ({ token }) => {
                    sent.push(token)
                    return { error: null }
                },
            },
        } as any)
        const save = async (isNew: boolean) => {
            await pdf.handlePagePut({
                identifier: {
                    normalizedUrl: 'a.pdf',
                    fullUrl: 'file:///a.pdf',
                },
                isNew,
                isPdf: true,
                isLocalPdf: isNew,
                tabId: 1,
            })
            await new Promise((resolve) => setTimeout(resolve, 10))
        }
        const environment = process.env.NODE_ENV
        // Nothing is sent from tests otherwise
        process.env.NODE_ENV = 'production'
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
        try {
            await save(true)
            expect(locators.map((l) => l.status)).toEqual(['uploading'])
            signedIn = true
            await save(false)
            await save(false)
        } finally {
            process.env.NODE_ENV = environment
            warn.mockRestore()
        }
        expect(locators.map((l) => l.status)).toEqual(['uploaded'])
        expect(sent).toEqual(['upload-1'])
    })
})

describe('PDFs from the web', () => {
    it('are fetched from their address, and only kept if they are PDFs', async () => {
        const web = 'https://memex.test/paper.pdf'
        const locators: any[] = [
            { locationScheme: 'normalized-url-v1', originalLocation: web },
        ]
        let body = '<html>sign in</html>'
        const sent: string[] = []
        const fetched: string[] = []
        const pdf = new PDFBackground({
            manifestVersion: '3',
            generateUploadId: () => 'upload-1',
            getNow: () => 1,
            fetch: async (url: string) => {
                fetched.push(url)
                const text = body
                return {
                    ok: true,
                    blob: async () => ({
                        slice: (from: number, to: number) => ({
                            text: async () => text.slice(from, to),
                        }),
                        text,
                    }),
                }
            },
            pageStorage: {
                findLocatorsByNormalizedUrl: async () => locators,
                storeLocators: async (args) => locators.push(...args.locators),
                updateLocatorStatus: async (args) => {
                    locators[1].status = args.status
                },
            },
            pdfUploads: {
                getUploadToken: async ({ uploadId }) => ({
                    error: null,
                    token: uploadId,
                }),
                uploadPdfContent: async ({ content }) => {
                    sent.push((content as any).text)
                    return { error: null }
                },
            },
        } as any)
        const save = async () => {
            await pdf.handlePagePut({
                identifier: { normalizedUrl: 'a.pdf', fullUrl: web },
                isNew: false,
                isPdf: true,
                isLocalPdf: false,
            })
            await new Promise((resolve) => setTimeout(resolve, 10))
        }
        const environment = process.env.NODE_ENV
        process.env.NODE_ENV = 'production'
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
        try {
            await save()
            expect(sent).toEqual([])
            body = '%PDF-1.7 the paper'
            await save()
            await save()
        } finally {
            process.env.NODE_ENV = environment
            warn.mockRestore()
        }
        expect(sent).toEqual(['%PDF-1.7 the paper'])
        expect(fetched).toEqual([web, web])
        expect(locators[1].status).toBe('uploaded')
    })
})
