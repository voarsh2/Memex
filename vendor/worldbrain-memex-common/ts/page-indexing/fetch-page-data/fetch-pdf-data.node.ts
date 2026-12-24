import fetch from 'node-fetch'
import { getDocument as getPDFDocument } from 'pdfjs-dist'
import type { ExtractedPDFData } from '../types'
import { extractDataFromPDFDocument } from '../content-extraction/extract-pdf-content'

export default async function fetchAndExtractPdfContent(
    fullPdfUrl: string,
    proxyUrl?: string,
): Promise<ExtractedPDFData> {
    let response = await fetch(fullPdfUrl)

    // Retry once with our proxy if we get a 403 - often arxiv gives 403s to reqs from our FB cloud functions
    if (response.status === 403 && proxyUrl != null) {
        response = await fetch(proxyUrl + encodeURIComponent(fullPdfUrl))
    }

    if (!response.ok) {
        throw new Error(
            `PDF fetch failed with HTTP status ${response.status}: ${response.statusText}`,
        )
    }

    const buffer = await response.buffer()
    const pdfDoc = await getPDFDocument(buffer).promise
    return extractDataFromPDFDocument(pdfDoc)
}
