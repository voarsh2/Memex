import type nodeFetch from 'node-fetch'
import type { TransformedText } from '@worldbrain/memex-stemmer/ts/types'
import type { PageMetadata } from '../content-extraction/types'

export type FetchPageData = (
    args: FetchPageDataDeps,
) => FetchPageDataReturnValue

export interface FetchPageDataDeps {
    url: string
    timeout?: number
    fetch: typeof fetch | typeof nodeFetch
    domParser: (html: string) => Document
    opts?: FetchPageDataOpts
    transformPageHTML: (opts: { html?: string }) => TransformedText
}

export interface FetchPageDataOpts {
    /** Denotes whether to attempt page text + metadata fetch. */
    includePageContent: boolean
    /** Denotes whether to attempt favicon fetch. */
    includeFavIcon: boolean
}

export type RunXHR = () => Promise<PageDataResult>
export type CancelXHR = () => void

export interface PageDataResult {
    favIconURI?: string
    htmlBody?: string
    pdfFingerprints?: string[]
    content?: Partial<PageMetadata> & { fullText?: string }
}

export interface FetchPageDataReturnValue {
    run: RunXHR
    cancel: CancelXHR
}
