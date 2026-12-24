import { createImageUrlFromId } from '../image-support/utils'

export default function replaceImgSrcWithFunctionOutputBrowser(
    htmlContent: string,
    env: 'development' | 'staging' | 'production' | string,
): string {
    const parser = new DOMParser()
    const doc = parser.parseFromString(htmlContent, 'text/html')
    const images = Array.from(doc.querySelectorAll('img'))
    for (let img of images) {
        const url = img.getAttribute('src')
        let remoteId = img.getAttribute('remoteid')
        let newSrc = null
        if (url.startsWith('data:')) {
            newSrc = url
        } else if (remoteId === url) {
            newSrc = createImageUrlFromId({ id: remoteId, env: env })
        } else {
            newSrc = url
        }
        img.setAttribute('src', newSrc)
    }
    return doc.body.innerHTML
}
export function replaceImgSrcWithRemoteIdBrowser(htmlContent: string) {
    const parser = new DOMParser()
    const doc = parser.parseFromString(htmlContent, 'text/html')
    const images = Array.from(doc.querySelectorAll('img'))
    for (let img of images) {
        let remoteId = img.getAttribute('remoteid')
        img.setAttribute('src', remoteId)
    }
    return doc.body.innerHTML
}
