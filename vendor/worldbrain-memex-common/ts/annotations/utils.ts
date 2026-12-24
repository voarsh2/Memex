import { PseudoSelection } from '../in-page-ui/types'
import type { Anchor } from './types'

// TODO: Support other selector descriptor types
export const getAnchorSelector = (
    anchor: Anchor,
    descriptorType: 'TextPositionSelector',
): { start: number } => {
    if (!anchor.descriptor) {
        return { start: 0 }
    }
    const content = anchor.descriptor.content
    return (
        content.find(
            (content) => content && content.type === descriptorType,
        ) ?? {
            start: 0,
        }
    )
}

export const isUrlForAnnotation = (url: string): boolean =>
    /#\d{10,}$/.test(url)

function checkAllowedNodeType(nodeName: string) {
    return ALLOWED_HTML_TAGS.some((tag) => tag === nodeName)
}

export function cloneSelectionAsPseudoObject(
    originalSelection: Selection,
): PseudoSelection {
    const ranges: Range[] = []
    for (let i = 0; i < originalSelection.rangeCount; i++) {
        ranges.push(originalSelection.getRangeAt(i).cloneRange())
    }

    const pseudoSelection: PseudoSelection = {
        anchorNode: originalSelection.anchorNode,
        anchorOffset: originalSelection.anchorOffset,
        focusNode: originalSelection.focusNode,
        focusOffset: originalSelection.focusOffset,
        isCollapsed: false,
        rangeCount: originalSelection.rangeCount,
        type: originalSelection.type,
        ranges: ranges,
        toString: () => originalSelection.toString(),
        getRangeAt: (index: number) => {
            if (index >= 0 && index < ranges.length) {
                return ranges[index].cloneRange()
            } else {
                throw new Error('Index out of bounds')
            }
        },
        containsNode: (
            node: Node,
            allowPartialContainment: boolean = false,
        ) => {
            return ranges.some((range) => {
                // This is a simplified check and may not fully replicate the original method's behavior
                if (allowPartialContainment) {
                    return (
                        node === range.commonAncestorContainer ||
                        node.contains(range.commonAncestorContainer)
                    )
                } else {
                    return (
                        node === range.startContainer &&
                        node === range.endContainer
                    )
                }
            })
        },
        // Add other methods as needed
    }

    return pseudoSelection
}

function isAncestorCodeElement(node: Node, depth: number = 6): boolean {
    let current = node
    for (let i = 0; i < depth; i++) {
        if (!current) break
        if (current.nodeName === 'CODE') return true
        current = current.parentNode
    }
    return false
}

export function getSelectionHtml(selection) {
    var html = ''
    if (typeof selection != 'undefined') {
        var sel = selection
        if (sel.toString().length > 0) {
            let topMostContainer = document.createElement('div')
            let container

            if (
                sel.getRangeAt(0).cloneContents().firstChild != null &&
                sel.getRangeAt(0).cloneContents().firstChild?.nodeName === 'LI'
            ) {
                container = document.createElement('ul')
            } else if (
                sel.getRangeAt(0).cloneContents().firstChild?.nodeName ===
                    'TR' &&
                sel.getRangeAt(0).cloneContents().lastChild?.nodeName === 'TR'
            ) {
                container = document.createElement('tbody')
            } else {
                container = document.createElement('div')
            }

            if (
                sel.getRangeAt(0).cloneContents().firstChild?.nodeName ===
                    'TR' &&
                sel.getRangeAt(0).cloneContents().lastChild?.nodeName === 'TR'
            ) {
                let tableContainer = document.createElement('div')
                tableContainer.classList.add('table-container')
                let table = document.createElement('table')
                tableContainer.appendChild(table)
                topMostContainer.appendChild(tableContainer)
                table.appendChild(container)
            } else {
                topMostContainer.appendChild(container)
            }

            for (var i = 0, len = sel.rangeCount; i < len; ++i) {
                let content = sel.getRangeAt(i).cloneContents()

                content.querySelectorAll('*').forEach((element) => {
                    let currentNodeValue =
                        element.childNodes[0]?.nodeValue ?? undefined

                    let newNodeValue
                    if (currentNodeValue != null) {
                        if (!currentNodeValue.trim().length) {
                            element.childNodes[0].nodeValue = ''
                        }
                    }
                    if (
                        element.getAttribute('hidden') ||
                        element.getAttribute('hidden') === '' ||
                        element.textContent.length === 0
                    ) {
                        element.parentNode.removeChild(element)
                    }
                })

                content.querySelectorAll('*').forEach((element) => {
                    if (!checkAllowedNodeType(element.nodeName)) {
                        if (
                            element.childNodes != null &&
                            element.childNodes.length > 0
                        ) {
                            let newNode = document.createElement('span')

                            element.childNodes.forEach((child) => {
                                newNode.appendChild(child)
                            })
                            element.parentNode.replaceChild(newNode, element)
                        } else {
                            element.parentNode.removeChild(element)
                        }
                    }
                })

                content.querySelectorAll('*').forEach((element) => {
                    let currentNodeValue =
                        element.childNodes[0]?.nodeValue ?? undefined

                    if (currentNodeValue != null) {
                        if (!currentNodeValue.trim().length) {
                            element.childNodes[0].nodeValue = ''
                        }
                    }

                    if (element.textContent.length === 0) {
                        element.parentNode.removeChild(element)
                    }
                })

                content.querySelectorAll('*').forEach((element) => {
                    element.removeAttribute('style')
                    element.removeAttribute('class')
                    element.removeAttribute('id')
                })

                container.appendChild(content)
            }

            // Detecting code blocks or if selected text is inside a code block. If so retain formatting

            const range = sel.getRangeAt(0)
            const commonAncestor = range.commonAncestorContainer

            // Get the HTML element from the original document
            const originalElement =
                commonAncestor.nodeType === Node.ELEMENT_NODE
                    ? commonAncestor
                    : commonAncestor.parentElement

            // Check the 6 immediate ancestors for <pre> or <code> elements
            let current = originalElement
            let ancestors = []

            for (let i = 0; i < 6; i++) {
                if (!current) break
                if (current.nodeName === 'PRE' || current.nodeName === 'CODE') {
                    ancestors = ['CODE', 'PRE']
                    break
                }
                current = current.parentNode
            }

            // Wrap the topMostContainer in the found ancestors in reverse order
            let topMostCodeOrPre = null
            let wrapper
            ancestors.forEach((tagName, index) => {
                wrapper = document.createElement(tagName.toLowerCase())
                if (index === 0) {
                    // Append all children of the container instead of the container itself
                    while (container.firstChild) {
                        wrapper.appendChild(container.firstChild)
                    }
                    topMostContainer.removeChild(container)
                } else {
                    wrapper.appendChild(topMostCodeOrPre)
                }
                topMostCodeOrPre = wrapper
            })
            if (ancestors.length > 0) {
                topMostContainer.appendChild(topMostCodeOrPre)
            }

            html = topMostContainer.innerHTML
        }
    }

    // let cleanedHTML = html?.replace(/[\t\n\r]+ /g, '')
    // cleanedHTML = cleanedHTML.replace(/([> ]) +/g, '>')
    let cleanedHTML = html?.replace(new RegExp('-</span><span>', 'g'), '')
    cleanedHTML = cleanedHTML?.replace(
        new RegExp('</span><span>', 'g'),
        ' </span><span>',
    )
    cleanedHTML = cleanedHTML?.replace(new RegExp('  ', 'g'), ' ')

    return cleanedHTML
}

export const ALLOWED_HTML_TAGS = [
    'A',
    'ABBR',
    'AREA',
    'ARTICLE',
    'ASIDE',
    'AUDIO',
    'B',
    'BASE',
    'BDI',
    'BDO',
    'BLOCKQUOTE',
    'BODY',
    'BR',
    'CAPTION',
    'CITE',
    'CODE',
    'COL',
    'COLGROUP',
    'DATA',
    'DATALIST',
    'DD',
    'DEL',
    'DETAILS',
    'DFN',
    'DIALOG',
    'DIV',
    // 'YT-FORMATTED-STRING',
    'DL',
    'DT',
    'EM',
    'FIELDSET',
    'FIGCAPTION',
    'FIGURE',
    'FOOTER',
    'H1',
    'H2',
    'H3',
    'H4',
    'H5',
    'H6',
    'HEAD',
    'HEADER',
    'HGROUP',
    'HR',
    'I',
    'IMG',
    'INS',
    'KBD',
    'LABEL',
    'LEGEND',
    'LI',
    'LINK',
    'MAIN',
    'MARK',
    'MENU',
    'META',
    'METER',
    'NAV',
    'OBJECT',
    'OL',
    'OPTGROUP',
    'OPTION',
    'OUTPUT',
    'P',
    'PICTURE',
    'PRE',
    'PROGRESS',
    'Q',
    'RP',
    'RT',
    'S',
    'SAMP',
    'SECTION',
    'SMALL',
    'SOURCE',
    'SPAN',
    'STRONG',
    'SUB',
    'SUMMARY',
    'SUP',
    'SVG',
    'TABLE',
    'TBODY',
    'TD',
    'TEMPLATE',
    'TEXTAREA',
    'TFOOT',
    'TH',
    'THEAD',
    'TIME',
    'TITLE',
    'TR',
    'TRACK',
    'U',
    'UL',
    'VAR',
    'VIDEO',
    'WBR',
]
