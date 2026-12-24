import { blobToDataUrl } from '../../utils/blob-to-data-url'

function getFavIconURLFromDOM(url: string, doc: Document): string {
    const favEl = doc.querySelector<HTMLLinkElement>('link[rel*="icon"]')
    const urlPage = new URL(url)
    if (favEl?.href) {
        let faviconUrl = favEl.href
        if (favEl.href.startsWith('/')) {
            faviconUrl = urlPage.protocol + '//' + urlPage.hostname + favEl.href
        }

        const urlFavIcon = new URL(faviconUrl)
        if (urlFavIcon.protocol.startsWith('chrome-extension')) {
            return faviconUrl.replace(urlFavIcon.origin, urlPage.origin)
        } else {
            return faviconUrl
        }
    } else {
        return `${urlPage.origin}/favicon.ico`
    }
}

async function getFavIcon(favIconUrl: string): Promise<string | null> {
    try {
        const response = await fetch(favIconUrl)

        if (response.status >= 400 && response.status < 600) {
            throw new Error(`Bad response from server: ${response.status}`)
        }
        const blob = await response.blob()
        return blobToDataUrl(blob)
    } catch (err) {
        return null
    }
}

const extractFavIcon = (url: string, doc = document) => {
    try {
        return getFavIcon(getFavIconURLFromDOM(url, doc))
    } catch (err) {
        console.log(err)

        return undefined // carry on without fav-icon
    }
}

export default extractFavIcon
