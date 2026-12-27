import { showArchiveInFrame } from '@worldbrain/memex-common/ts/page-versions/show'
import type { PageArchive } from '@worldbrain/memex-common/ts/page-versions/types'
import { CLOUDFLARE_WORKER_URLS } from '@worldbrain/memex-common/ts/content-sharing/storage/constants'
import { PDF_PROXY_ROUTE } from '@worldbrain/memex-common/ts/cloudflare-worker/constants'
import { ARCHIVE_PROXY_URL } from './api'
import { determineEnv } from '../../../utils/runtime-environment'

export const convertRelativeUrlsToAbsolute = async (
    html: string,
    originalUrl: string,
): Promise<string> => {
    const parsedOriginalUrl = new URL(originalUrl)
    const disableScripts = parsedOriginalUrl.hostname.endsWith('substack.com')

    const parser = new DOMParser()
    const iframeDoc = parser.parseFromString(html, 'text/html')

    let baseUrl = originalUrl
    const base = iframeDoc.querySelector(
        'html > base, head > base',
    ) as HTMLBaseElement | null
    if (base) {
        baseUrl = new URL(base.href, originalUrl).toString()
    }

    const srcElements = iframeDoc.querySelectorAll('[src]')
    for (const element of srcElements) {
        const tagName = element.tagName.toLowerCase()
        if (tagName === 'img') {
            continue
        }

        const src = element.getAttribute('src')
        if (src) {
            if (disableScripts && tagName === 'script') {
                element.setAttribute('src', '/memex-script-disabled.js')
            } else {
                const absUrl = new URL(src, baseUrl).toString()
                const proxiedUrl = `${ARCHIVE_PROXY_URL}/webarchive?url=${encodeURIComponent(
                    absUrl,
                )}`
                element.setAttribute('src', proxiedUrl)
            }
        }
    }

    // Create a <script> tag to inject our own script in there
    const script = iframeDoc.createElement('script')
    script.src = `${window.location.origin}/reader-injection.js`
    iframeDoc.head.appendChild(script)

    // if ('serviceWorker' in navigator) {
    //     try {
    //         const registration = await navigator.serviceWorker.register(
    //             `${window.parent.location.origin}/reader-sw.js`,
    //             {
    //                 scope: window.location.origin + '/',
    //             },
    //         )
    //         const worker =
    //             registration.active ??
    //             registration.waiting ??
    //             registration.installing
    //         await new Promise<void>((resolve) => {
    //             if (worker?.state === 'activated') {
    //                 resolve()
    //                 return
    //             }
    //             worker?.addEventListener('statechange', (event) => {
    //                 if (worker.state === 'activated') {
    //                     resolve()
    //                 }
    //             })
    //         })
    //         console.log(registration)
    //         if (registration.installing) {
    //             console.log('Service worker installing')
    //         } else if (registration.waiting) {
    //             console.log('Service worker installed')
    //         } else if (registration.active) {
    //             console.log('Service worker active')
    //         }
    //     } catch (error) {
    //         console.error(`Registration failed with ${error}`)
    //     }
    // }

    // ;(global as any).injected = {
    //     sendMessageFromIframe: (message: any) => {
    //         console.log('msg', message)
    //     },
    // }

    // const script = doc.createElement('script')
    // script.src = `${window.location.origin}/reader-injection.js`
    // doc.head.appendChild(script)

    const hrefElements = iframeDoc.querySelectorAll('[href]')
    for (const element of hrefElements) {
        const tagName = element.tagName.toLowerCase()
        if (tagName === 'base') {
            continue
        }

        const isLink = tagName === 'a'
        if (isLink) {
            element.setAttribute('target', '_blank')
            element.setAttribute('rel', 'noopener noreferrer')
        }
        const href = element.getAttribute('href')
        if (href) {
            let fixedUrl = ''
            try {
                fixedUrl = new URL(href, baseUrl).toString()
            } catch (e) {
                continue
            }
            if (!isLink) {
                fixedUrl = `${ARCHIVE_PROXY_URL}/webarchive?url=${encodeURIComponent(
                    fixedUrl,
                )}`
            }
            element.setAttribute('href', fixedUrl)
        }
    }

    const imgElements = iframeDoc.querySelectorAll('img')
    for (const element of imgElements) {
        const origSrc = element.getAttribute('src')
        if (!origSrc) {
            continue
        }
        const absUrl = new URL(origSrc, baseUrl).toString()
        const proxiedUrl = `${ARCHIVE_PROXY_URL}/webarchive?url=${encodeURIComponent(
            absUrl,
        )}`
        element.setAttribute('src', proxiedUrl)

        const imgElement = element as HTMLImageElement
        if (!imgElement.srcset) {
            continue
        }
        element.srcset = imgElement.srcset
            .split(',')
            .map((setEntry) => {
                const entryParts = setEntry.split(' ')
                const absUrl = new URL(entryParts[0], baseUrl).toString()
                const proxiedUrl = `${ARCHIVE_PROXY_URL}/webarchive?url=${encodeURIComponent(
                    absUrl,
                )}`
                return [proxiedUrl, ...entryParts.slice(1)].join(' ')
            })
            .join(', ')
    }

    injectIframeHighlightsCSS(document, iframeDoc)

    const serializer = new XMLSerializer()
    const modifiedHtml = serializer.serializeToString(iframeDoc)

    return modifiedHtml
}

// TODO: This code is fragile. There must be a better way to get these styles to the iframe
//  The <style>/<link> tag is in the parent document <head> because of webpack config
function injectIframeHighlightsCSS(
    parentDoc: Document,
    iframeDoc: Document,
): void {
    if (process.env.NODE_ENV === 'development') {
        // Covers development build with CSS inlined in a <style> tag
        const parentDocStyleEls = parentDoc.head.querySelectorAll<HTMLStyleElement>(
            'style[type="text/css"]',
        )
        const highlightStyleEl = Array.from(parentDocStyleEls).find((el) =>
            el.innerText.includes('memex-highlight'),
        )
        if (highlightStyleEl) {
            iframeDoc.head.appendChild(highlightStyleEl.cloneNode(true))
        }
    } else {
        // Covers production build, with separate CSS file
        const linkEls = parentDoc.head.querySelectorAll<HTMLLinkElement>(
            'link[href$=".css"]',
        )
        const highlightLinkEl = Array.from(linkEls).find((el) =>
            /main\..+\.chunk\.css$/.test(el.href),
        )

        if (highlightLinkEl) {
            const iframeLinkElement = iframeDoc.createElement('link')
            iframeLinkElement.rel = 'stylesheet'
            iframeLinkElement.href = highlightLinkEl.href
            iframeDoc.head.appendChild(iframeLinkElement)
        }
    }
}

export const waitForIframeLoad = (iframe: HTMLIFrameElement) =>
    new Promise<void>((resolve, reject) => {
        iframe.onerror = (err) => reject(err)
        iframe.onload = () => resolve()
    })

export function createReaderIframe(doc = document): HTMLIFrameElement {
    const iframe = doc.createElement('iframe')
    iframe.width = '100%'
    iframe.height = '100%'
    iframe.style.border = 'none'
    iframe.style.minHeight = '100px'
    iframe.style.display = 'flex'
    iframe.style.flex = '1'
    return iframe
}

const escaped = (text: string) =>
    text.replace(/&/g, '&amp;').replace(/</g, '&lt;')

/** Said at the top of what the reader shows, so it is clear what that is */
export const readerNotice = (text: string, html = '') =>
    `<div style="font: 13px sans-serif; color: #444; background: #f0f0f0; padding: 8px 12px; margin-bottom: 12px">${escaped(text)}${html}</div>`

/** A full copy of the page, as the extension took it, with working links */
export function showPageSnapshot(
    archive: PageArchive,
    containerEl: HTMLElement,
    sharing?: CopySharing,
): HTMLIFrameElement {
    const iframe = showArchiveInFrame(archive, containerEl)
    iframe.width = '100%'
    iframe.height = '100%'
    iframe.style.cssText = createReaderIframe().style.cssText
    const copy = iframe.contentDocument!
    copy.body.insertAdjacentHTML(
        'afterbegin',
        readerNotice(
            `Copy saved on ${new Date(archive.capturedAt).toLocaleString()}. “Open Original” shows the live page.`,
            copySharingLink(sharing),
        ),
    )
    openLinksFrom(copy, archive.url, sharing)
    return iframe
}

/** The frame may not open tabs itself, so this page does */
function openLinksFrom(
    frameDocument: Document,
    baseUrl: string,
    sharing?: CopySharing,
) {
    frameDocument.addEventListener('click', (event) => {
        const link = (event.target as Element).closest?.('a[href]')
        if (!link) {
            return
        }
        event.preventDefault()
        if (link.hasAttribute(SHARE_COPY_LINK)) {
            sharing?.toggle().then(() => window.location.reload())
            return
        }
        if (link.hasAttribute(SAVED_COPY_LINK)) {
            const own = new URL(window.location.href)
            own.searchParams.set(SAVED_COPY_PARAM, 'saved')
            window.location.assign(own.href)
            return
        }
        const url = new URL(link.getAttribute('href')!, baseUrl)
        if (url.protocol === 'http:' || url.protocol === 'https:') {
            window.open(url.href, '_blank', 'noopener')
        }
    })
}

export const SAVED_COPY_PARAM = 'copy'
const SAVED_COPY_LINK = 'data-memex-saved-copy'
const SHARE_COPY_LINK = 'data-memex-share-copy'

/** For the owner of a shared list: whether its readers see the saved copy */
export interface CopySharing {
    shown: boolean
    toggle: () => Promise<void>
}

export function copySharingLink(sharing?: CopySharing): string {
    if (!sharing) {
        return ''
    }
    const [state, action] = sharing.shown
        ? ['People with this link can see this copy.', 'Stop showing it']
        : ['Only you can see this copy.', 'Let people with this link see it']
    return ` ${state} <a href="#" ${SHARE_COPY_LINK}>${action}</a>`
}

/** Copies shown to readers, whose frames may still open links */
export function openSavedHtmlLinks(
    iframe: HTMLIFrameElement,
    baseUrl: string,
    sharing?: CopySharing,
) {
    iframe.addEventListener('load', () =>
        openLinksFrom(iframe.contentDocument!, baseUrl, sharing),
    )
}

/**
 * A page fetched just now. Its scripts are dropped and the frame runs none, so
 * it cannot reach this app or the sign-in it holds
 */
export function showLivePage(
    page: { url: string; html: string },
    offerSavedCopy: boolean,
): HTMLIFrameElement {
    const parsed = new DOMParser().parseFromString(page.html, 'text/html')
    parsed
        .querySelectorAll('script, base, meta[http-equiv], object, embed')
        .forEach((element) => element.remove())
    const base = parsed.createElement('base')
    base.href = page.url
    const referrer = parsed.createElement('meta')
    referrer.name = 'referrer'
    referrer.content = 'no-referrer'
    parsed.head.prepend(base, referrer)
    parsed.body.insertAdjacentHTML(
        'afterbegin',
        readerNotice(
            'Live page, with its scripts switched off.',
            offerSavedCopy
                ? ` <a href="#" ${SAVED_COPY_LINK}>Show the saved copy</a>`
                : '',
        ),
    )
    const iframe = createReaderIframe()
    iframe.setAttribute('sandbox', 'allow-same-origin allow-popups')
    iframe.srcdoc = `<!DOCTYPE html>${parsed.documentElement.outerHTML}`
    iframe.addEventListener('load', () =>
        openLinksFrom(iframe.contentDocument!, page.url),
    )
    return iframe
}

export const createIframeForHtml = async (
    html: string,
): Promise<HTMLIFrameElement> => {
    const blob = new Blob([html], { type: 'text/html' })
    return createIframeForBlob(blob)
}

export const createIframeForBlob = async (
    blob: Blob,
): Promise<HTMLIFrameElement> => {
    const iframe = createReaderIframe()
    const blobUrl = URL.createObjectURL(blob)
    iframe.src = blobUrl
    return iframe
}

export const createIframeForPDFViewer = (): HTMLIFrameElement => {
    const iframe = createReaderIframe()
    iframe.src = `${window.location.origin}/pdfjs/viewer.html`
    iframe.id = 'pdf-iframe-memex-social'
    return iframe
}

export function getReaderYoutubePlayerId(normalizedPageUrl: string) {
    return `reader_youtube_player_${normalizedPageUrl}`
}

export async function loadPDFInViewer(
    pdfJsViewer: { open: (url: string) => Promise<void> },
    pdfUrl: string,
): Promise<void> {
    const validErrMessages = [
        'NetworkError when attempting to fetch resource.', // This is the FF error for CORS related stuff
        'Failed to fetch', // This is the equiv error on Chrome
    ]

    // TODO: Document why this setTimeout is here
    setTimeout(async () => {
        await pdfJsViewer.open(pdfUrl).catch((err) => {
            if (!validErrMessages.includes(err.message)) {
                throw err
            }
            // If it didn't work the first time, it's possibly a CORS issue, thus retry through our proxy
            //  NOTE: PDF.js doesn't distinguish CORS errors from other PDF fetch issues, so this will have false positives
            const workerUrl =
                determineEnv() === 'production'
                    ? CLOUDFLARE_WORKER_URLS.production
                    : CLOUDFLARE_WORKER_URLS.staging

            const pdfProxyUrl = `${workerUrl}${PDF_PROXY_ROUTE}?url=${encodeURIComponent(
                pdfUrl,
            )}`

            return pdfJsViewer.open(pdfProxyUrl)
        })
    }, 200)
}
