import { DEFAULT_TERM_SEPARATOR } from '@worldbrain/memex-stemmer/ts/constants'
import { transformPageText } from '@worldbrain/memex-stemmer/ts/transform-page-text'
import { extractContent } from './utils'
import type { PipelineReq, PipelineRes } from './types'
import { normalizeUrl } from '../url-utils/normalize'
import { extractUrlParts } from '../url-utils/extract-parts'

export type PagePipeline = (req: PipelineReq) => Promise<PipelineRes>

export class PipelineError extends Error {}

/**
 * @returns Set of "words-of-interest" - determined by pre-proc logic in `transformPageText` - extracted from `text`.
 */
export function extractTerms(text: string): Set<string> {
    if (!text || !text.length) {
        return new Set()
    }

    const { text: transformedText } = transformPageText(text)

    if (!transformedText || !transformedText.length) {
        return new Set()
    }

    return new Set(
        extractContent(transformedText, {
            separator: DEFAULT_TERM_SEPARATOR,
        }),
    )
}

/**
 * Given some page data, applies some transformations to the text and
 * returns page data ready for creation of new Page model instance.
 *
 * @returns Resolves to an object containing all data needed for Page model.
 */
const pipeline: PagePipeline = ({
    pageDoc: { content = {}, url, originalUrl, getFullText, ...data },
}) => {
    // First apply transformations to the URL
    const { pathname, hostname, domain } = extractUrlParts(originalUrl ?? url)

    // Extract all terms out of processed content
    const terms = [...extractTerms(content.fullText)]
    const titleTerms = [...extractTerms(content.title)]
    const urlTerms = [...extractTerms(pathname)]

    return Promise.resolve({
        url: normalizeUrl(url),
        fullUrl: url,
        fullTitle: content.title,
        text: content.fullText,
        terms,
        urlTerms,
        titleTerms,
        domain,
        hostname,
        tags: [],
        pageMetadata: content.metadata,
        ...data,
    })
}

export default pipeline
