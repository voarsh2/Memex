// All that serialising a selection to HTML escapes
const ENTITIES = { amp: '&', lt: '<', gt: '>', nbsp: ' ' }

/** The text of a highlight, which is stored as the HTML that was selected */
export const quoteText = (html: string) =>
    html
        .replace(/<[^>]*>/g, '')
        .replace(/&(amp|lt|gt|nbsp);/g, (_, name) => ENTITIES[name])

/**
 * Where a highlighted passage is in a document. Spacing is ignored, as a quote
 * taken from a selection need not match the text nodes' own
 */
export function findQuote(doc: Document, quote: string): Range | null {
    const wanted = quote.replace(/\s+/g, '')
    if (!wanted) {
        return null
    }
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT)
    let text = ''
    const places: Array<[Node, number]> = []
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.parentElement?.closest('script, style, noscript')) {
            continue
        }
        const value = node.textContent
        for (let i = 0; i < value.length; i++) {
            if (!/\s/.test(value[i])) {
                text += value[i]
                places.push([node, i])
            }
        }
    }
    const at = text.indexOf(wanted)
    if (at === -1) {
        return null
    }
    const range = doc.createRange()
    range.setStart(...places[at])
    const [endNode, endOffset] = places[at + wanted.length - 1]
    range.setEnd(endNode, endOffset + 1)
    return range
}
