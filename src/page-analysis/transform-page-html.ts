// The worker entry is the browser-safe LinkeDOM build. The package root
// imports its optional Node canvas implementation, which is not part of an
// extension service worker and cannot be bundled as an ES module.
import { parseHTML } from 'linkedom/worker'

export interface TransformPageHTMLInput {
    html?: string
}

export interface TransformPageHTMLOutput {
    text: string
    lenBefore: number
    lenAfter: number
}

const BLOCK_ELEMENTS =
    'address,article,aside,blockquote,br,caption,dd,details,div,dl,dt,figcaption,figure,footer,h1,h2,h3,h4,h5,h6,header,hr,li,main,nav,ol,p,pre,section,summary,table,td,th,tr,ul'

/** Extract readable text from HTML in a service-worker-safe way. */
export function transformPageHTML({
    html = '',
}: TransformPageHTMLInput): TransformPageHTMLOutput {
    if (!html) {
        return { text: '', lenBefore: 0, lenAfter: 0 }
    }

    // Pages arrive as `document.body.innerHTML`. LinkeDOM, unlike a browser,
    //  doesn't move a fragment into <body>, so without this it reads as empty
    const isDocument = /^\s*<(!doctype|html)/i.test(html)
    const { document } = parseHTML(
        isDocument ? html : `<html><body>${html}</body></html>`,
    )
    for (const selector of ['script', 'style', 'noscript', 'template', 'svg']) {
        document.querySelectorAll(selector).forEach((node) => node.remove())
    }
    // `textContent` glues neighbouring blocks into one unsearchable word
    document.querySelectorAll(BLOCK_ELEMENTS).forEach((node) => {
        node.before(' ')
        node.after(' ')
    })

    const text = (document.body?.textContent ?? '')
        .replace(/\u00a0/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()

    return { text, lenBefore: html.length, lenAfter: text.length }
}
