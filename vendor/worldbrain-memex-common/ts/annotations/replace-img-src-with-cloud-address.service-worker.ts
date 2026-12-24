import { parseHTML } from 'linkedom/worker'
import { createImageUrlFromId } from '../image-support/utils'

export default function replaceImgSrcWithCloudAddress(
    htmlContent: string,
    env: 'development' | 'staging' | 'production' | string,
): string {
    // Renaming this so it doesn't get confused
    const { document: doc } = parseHTML(htmlContent)
    const imageElements = doc.querySelectorAll('img')
    for (const img of Array.from(imageElements)) {
        if (!img.src || img.src.startsWith('data:')) {
            continue
        }
        const remoteId = img.getAttribute('remoteid')
        img.src = createImageUrlFromId({ id: remoteId, env })
    }
    return doc.toString()
}
