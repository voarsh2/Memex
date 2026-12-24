import { FetchPageDataError } from './errors'
import { extractRawPageContent } from '../content-extraction/extract-page-content'
import extractFavIcon from '../content-extraction/extract-page-fav-icon'
import { fetchDOMForUrl } from './fetch-dom-for-url'
import type { FetchPageData, FetchPageDataOpts, PageDataResult } from './types'

export const defaultOpts: FetchPageDataOpts = {
    includePageContent: false,
    includeFavIcon: false,
}

// TODO: Simplify this function's signature. I don't think we're needing to cancel page fetches anymore
/**
 * Given a URL will attempt an async fetch of the text and metadata from the underlying page.
 */
export const fetchPageData: FetchPageData = ({
    url,
    fetch,
    domParser,
    timeout = 10000,
    transformPageHTML,
    opts = defaultOpts,
}) => {
    const req = fetchDOMForUrl(url, { timeout, domParser, fetch })
    return {
        cancel: req.cancel,
        run: async function () {
            const doc = await req.run()

            if (!doc) {
                throw new FetchPageDataError('Cannot fetch DOM', 'temporary')
            }

            const rawContent = extractRawPageContent(doc, url)
            const result: PageDataResult = { htmlBody: rawContent.body }
            const title = doc.title

            if (opts.includePageContent) {
                const fullText = transformPageHTML({ html: rawContent.body })
                    .text
                result.content = { ...rawContent, fullText, title }
            }
            if (opts.includeFavIcon) {
                result.favIconURI = await extractFavIcon(url, doc)
            }

            return result
        },
    }
}
