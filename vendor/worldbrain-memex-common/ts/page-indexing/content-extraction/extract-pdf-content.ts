import { transformPageText } from '@worldbrain/memex-stemmer/ts/transform-page-text'
import type { PDFDocumentProxy } from 'pdfjs-dist/types/display/api'
import type { ExtractedPDFData, MemexPDFMetadata } from '../types'
import { PDF_RAW_TEXT_SIZE_LIMIT } from '../constants'
import { getPDFTitle } from './get-title'

export const extractDataFromPDFDocument = async (
    pdf: PDFDocumentProxy,
    keepOriginalFullText?: boolean,
): Promise<ExtractedPDFData> => {
    // Read text from pages one by one (in parallel may be too heavy).
    const pageTexts = []
    let truncated = false
    let pageIndex = 0
    let textSize = 0

    const metadata = await pdf.getMetadata()
    const downloadInfo = await pdf.getDownloadInfo()
    const pageNumber = pdf.numPages

    let pdfTitle: string = ''

    if (metadata?.metadata?.getAll().Title == null) {
        pdfTitle = await getPDFTitle(pdf)
    }

    for (pageIndex = 0; pageIndex < pageNumber; ++pageIndex) {
        const page = await pdf.getPage(pageIndex + 1) // starts at page number 1, not 0
        // wait for object containing items array with text pieces
        const pageItems = await page.getTextContent()
        const pageText = pageItems.items.map((item) => item.str).join(' ')
        textSize += pageText.length
        if (textSize > PDF_RAW_TEXT_SIZE_LIMIT) {
            truncated = true
            break
        }
        pageTexts.push(pageText)
    }

    // Run the joined texts through our pipeline
    const { text: processedText } = transformPageText(pageTexts.join(' '), {})

    const pdfMetadata: MemexPDFMetadata = {
        memexTotalPages: pdf.numPages,
        memexIncludedPages: pageIndex,
        memexDocumentBytes: downloadInfo?.length ?? null,
        memexOutline: (await pdf.getOutline()) ?? null,
        documentInformationDict: metadata?.info ?? null,
        metadataMap: metadata?.metadata?.getAll() ?? null,
        fingerprints: (pdf as any).fingerprints
            ? (pdf as any).fingerprints
            : [pdf.fingerprint],
    }

    return {
        pdfMetadata,
        pdfPageTexts: pageTexts,
        fullText: keepOriginalFullText ? pageTexts.join(' ') : processedText,
        author: metadata.info['Author'],
        title: metadata.info['Title'] || pdfTitle,
        keywords: metadata.info['Keywords'],
    }
}
