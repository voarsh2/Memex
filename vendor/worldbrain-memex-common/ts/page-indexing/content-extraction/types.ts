export type ExtractRawPageContent<Ret extends RawPageContent> = (
    doc: Document,
    url: string,
) => Ret

export type RawPageContent = RawHtmlPageContent | RawPdfPageContent

export interface RawHtmlPageContent {
    type: 'html'
    url: string
    body: string
    lang: string
    metadata: PageMetadata
}

export type PageMetadata = {
    title: string
    image: string
    provider: string
    authors: string[]
    keywords: string[]
    description: string
    canonicalUrl: string
    publishedTime: string
}

export interface RawPdfPageContent {
    type: 'pdf'
    url: string
    title?: string
}

export interface PageContent {
    metadata?: PageMetadata
    fullText: string
    title: string
    lang?: string
}

export interface SchemaOrgDoc {
    author: SchemaOrgAuthorDoc | SchemaOrgAuthorDoc[]
}

export interface SchemaOrgAuthorDoc {
    name: string
}
