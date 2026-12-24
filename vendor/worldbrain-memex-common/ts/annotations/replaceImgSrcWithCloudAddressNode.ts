import * as cheerio from 'cheerio'
import { createImageUrlFromId } from '../image-support/utils'

export default function replaceImgSrcWithFunctionOutputNode(
    htmlContent: string,
    env: 'development' | 'staging' | 'production' | string,
): string {
    const $ = cheerio.load(htmlContent)

    $('img').each(function () {
        const img = $(this)
        const url = img.attr('src')
        let remoteId = img.attr('remoteid')

        if (url && !url.startsWith('data:')) {
            const newSrc = createImageUrlFromId({
                id: remoteId,
                env: env,
            })
            img.attr('src', newSrc)
        }
    })

    return $.html()
}
