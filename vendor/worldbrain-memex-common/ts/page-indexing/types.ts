import type { PageContent, PageMetadata } from './content-extraction/types'
import type {
    ContentLocatorType,
    ContentLocatorFormat,
    LocationSchemeType,
    ContentFingerprint,
} from '../personal-cloud/storage/types'

export interface ContentIdentifier {
    normalizedUrl: string
    fullUrl: string
}

export type ContentLocator = Partial<ContentFingerprint> & {
    normalizedUrl: string
    locationType: ContentLocatorType
    location: string
    format: ContentLocatorFormat
    originalLocation: string
    locationScheme: LocationSchemeType
    primary: boolean
    valid: boolean
    version: number
    status?: string
    lastVisited?: number
    contentSize?: number // in bytes
}

export type VisitInput = number

export interface PageAddRequest {
    pageDoc: PageDoc
    visits: VisitInput[]
    rejectNoContent?: boolean
}

export interface PageDoc {
    content: Partial<PageContent>
    url: string
    originalUrl?: string
    favIconURI?: string
    screenshotURI?: string
    [extra: string]: any
}

export interface PipelineReq {
    pageDoc: PageDoc & Partial<ExtractedPDFData>
}

export interface PipelineRes extends Partial<ExtractedPDFData> {
    url: string

    // Display data
    fullUrl: string
    fullTitle: string

    // Indexed data
    domain: string
    hostname: string
    terms: string[]
    urlTerms: string[]
    titleTerms: string[]
    htmlBody?: string

    // Misc.
    favIconURI?: string
    screenshotURI?: string
    text?: string
    pageMetadata?: PageMetadata
}

export interface MemexPDFMetadata {
    memexTotalPages: number
    memexIncludedPages: number
    memexDocumentBytes?: number
    /** This value mirrors what's returned from PDFJS's PDFDocumentProxy.getOutline */
    memexOutline?: any[]
    metadataMap?: any
    documentInformationDict?: any
    fingerprints: string[]
}

export interface ExtractedPDFData {
    pdfMetadata: MemexPDFMetadata
    pdfPageTexts: string[]
    fullText: string
    title: string
    author?: string
    keywords?: string[]
}
