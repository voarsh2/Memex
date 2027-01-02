import type { PDFDocumentProxy } from 'pdfjs-dist/types/display/api'
import html2canvas from 'html2canvas'
import * as Global from './global'
import { setupSavedPageReading } from 'src/consumption-progress/content-script'
import { pdfContentUrl } from '@worldbrain/memex-common/ts/consumption-progress/progress'
import {
    FingerprintSchemeType,
    ContentFingerprint,
} from '@worldbrain/memex-common/ts/personal-cloud/storage/types'
import type { InPDFPageUIContentScriptRemoteInterface } from 'src/in-page-ui/content_script/types'
import type { GetContentFingerprints } from './types'
import { makeRemotelyCallableType } from 'src/util/webextensionRPC'
import { extractDataFromPDFDocument } from '@worldbrain/memex-common/ts/page-indexing/content-extraction/extract-pdf-content'
import { getPDFTitle } from '@worldbrain/memex-common/ts/page-indexing/content-extraction/get-title'

/** The document the viewer has loaded, once it has */
const waitForDocument = async (): Promise<PDFDocumentProxy> => {
    while (true) {
        const pdfViewer = (globalThis as any)['PDFViewerApplication']?.pdfViewer
        const pdfDocument: PDFDocumentProxy = pdfViewer?.pdfDocument
        if (pdfDocument) {
            document.title = await getPDFTitle(pdfDocument)
            globalThis['__setDarkMode'] = (isDark: boolean) =>
                (pdfViewer.viewer.style.filter = `invert(${
                    isDark ? 1 : 0
                }) contrast(75%)`)
            return pdfDocument
        }
        await new Promise((resolve) => setTimeout(resolve, 200))
    }
}

const getContentFingerprints: GetContentFingerprints = async () => {
    const pdfDocument: any = await waitForDocument()
    return (pdfDocument.fingerprints ?? [pdfDocument.fingerprint])
        .filter((fingerprint) => fingerprint != null)
        .map(
            (fingerprint): ContentFingerprint => ({
                fingerprintScheme: FingerprintSchemeType.PdfV1,
                fingerprint,
            }),
        )
}

Global.main({
    loadRemotely: false,
    getContentFingerprints,
    htmlElToCanvasEl: (el) => html2canvas(el),
}).then(async ({ inPageUI, pdfBG }) => {
    // DEBUG: Use this in console to debug screenshot UX
    // ;(window as any)['promptPdfScreenshot'] = promptPdfScreenshot
    // // DEBUG: Uncomment to trigger screenshot as soon as PDF is loaded
    // setTimeout(() => {
    //     promptPdfScreenshot()
    // }, 0)
    // ;(window as any)['testPdfScreenshotAnchoring'] = () => {
    //     const anchor: PdfScreenshotAnchor = {
    //         pageNumber: 2,
    //         position: [91.19998168945312, 122.19999694824219],
    //         dimensions: [634, 388],
    //     }
    //     return anchorPdfScreenshot(anchor)
    // }

    makeRemotelyCallableType<InPDFPageUIContentScriptRemoteInterface>({
        extractPDFContents: async () => {
            return extractDataFromPDFDocument(await waitForDocument())
        },
        getObjectUrlForPdf: async () => {
            const content = await (await waitForDocument()).getData()
            const blob = new Blob([content])
            return { objectUrl: URL.createObjectURL(blob) }
        },
        setPdfUploadState: async (isUploading) => {
            // TODO: Do something with uploading state
        },
    })
    await inPageUI.showSidebar()

    const pdfDocument = await waitForDocument()
    const { pdfViewer } = (globalThis as any).PDFViewerApplication
    setupSavedPageReading({
        url: pdfContentUrl(pdfDocument),
        scrollElement: document.getElementById('viewerContainer')!,
        getPage: () => ({
            pageNumber: pdfViewer.currentPageNumber,
            pageCount: pdfDocument.numPages,
        }),
    })
})
