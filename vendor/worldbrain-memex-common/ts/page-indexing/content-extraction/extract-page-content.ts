import { getMetadata } from 'page-metadata-parser'
import PAGE_METADATA_RULES from './page-metadata-rules'
import type {
    RawHtmlPageContent,
    ExtractRawPageContent,
    PageMetadata,
    SchemaOrgDoc,
    SchemaOrgAuthorDoc,
} from './types'

const DEF_LANG = 'en'

/**
 * Extracts content from the DOM, both searchable terms and other metadata.
 */
export const extractRawPageContent: ExtractRawPageContent<RawHtmlPageContent> = (
    doc,
    url,
) => {
    const metadata: PageMetadata = {
        ...getMetadata(doc, url, PAGE_METADATA_RULES),
        authors: [],
    }
    const trackAuthor = (author: SchemaOrgAuthorDoc | string) =>
        typeof author === 'string'
            ? metadata.authors.push(author)
            : metadata.authors.push(author.name)

    // Try to extract author name/s from schema.org JSON
    const schemaOrgDocs: SchemaOrgDoc[] = Array.from(
        doc.querySelectorAll("script[type='application/ld+json']"),
    )
        .map((el) => el.innerHTML)
        .filter(
            (jsonStr) =>
                jsonStr.includes('https://schema.org') ||
                jsonStr.includes('http://schema.org'),
        )
        .map((jsonStr) => {
            try {
                const doc = JSON.parse(jsonStr)
                return doc
            } catch (err) {
                return null
            }
        })
        .filter((doc) => doc != null)

    for (const doc of schemaOrgDocs) {
        if (!doc.author) {
            continue
        }

        if (Array.isArray(doc.author)) {
            doc.author.forEach(trackAuthor)
        } else {
            trackAuthor(doc.author)
        }
    }

    return {
        url,
        type: 'html',
        body: doc.body.innerHTML,
        lang: doc.documentElement.lang ?? DEF_LANG,
        metadata,
    }
}
