import * as domTextQuote from 'dom-anchor-text-quote'
import * as domTextPosition from 'dom-anchor-text-position'
import * as hypHTMLAnchoring from './anchoring/html'
import { anchor as PDFAnchor, describe as PDFDescribe } from './anchoring/pdf'
import { highlightDOMRange } from './highlight-dom-range'
import type { Descriptor, PdfScreenshotAnchor } from './types'
import { PseudoSelection } from '../in-page-ui/types'

export async function selectionToDescriptor({
    _document = document,
    _window = window,
    selection,
    isPdf,
}: {
    selection: PseudoSelection
    _document?: Document
    _window?: Window
    isPdf: boolean
}): Promise<Descriptor> {
    if (selection === null || selection.isCollapsed) {
        return null
    }

    try {
        const range = selection.getRangeAt(0)
        const root = _document.body
        const content = isPdf
            ? await PDFDescribe(
                  root,
                  range,
                  () => _window['PDFViewerApplication']?.pdfViewer,
              )
            : hypHTMLAnchoring.describe(root, range)
        return {
            strategy: 'hyp-anchoring',
            content,
        }
    } catch (e) {
        return null
    }
}

export async function descriptorToRange({
    _document = document,
    _window = window,
    descriptor,
    isPdf,
}: {
    descriptor: Descriptor
    _document?: Document
    _window?: Window
    isPdf: boolean
}): Promise<Range> {
    function hasAncestor<T extends HTMLElement>(
        node: T,
        test: (node: T) => boolean,
    ) {
        while (node !== _document.body) {
            if (test(node)) {
                return true
            }
            node = node.parentNode as any
        }

        return false
    }

    const root = _document.body

    if (descriptor.strategy === 'dom-anchor-text-quote') {
        return domTextQuote.toRange(root, descriptor.content)
    }
    if (descriptor.strategy === 'hyp-anchoring') {
        if (isPdf) {
            return PDFAnchor(
                root,
                descriptor.content,
                () => _window['PDFViewerApplication']?.pdfViewer,
            )
        }
        return hypHTMLAnchoring.anchor(root, descriptor.content)
    }

    const rangeFromQuote = domTextQuote.toRange(
        root,
        descriptor.content.textQuote,
    )
    if (!rangeFromQuote) {
        return null
    }
    if (
        !hasAncestor(
            rangeFromQuote.commonAncestorContainer,
            (node) => node.tagName && node.tagName.toLowerCase() === 'script',
        )
    ) {
        return rangeFromQuote
    }

    const rangeFromPosition = domTextPosition.toRange(root, descriptor.content)
    if (!rangeFromPosition) {
        return null
    }
    if (rangeFromPosition.toString() === descriptor.content.string) {
        return rangeFromPosition
    }

    return null
}

export function markRange({
    range,
    cssClass,
}: {
    range: Range
    cssClass: string
}) {
    return highlightDOMRange(range, cssClass)
}
