import tinycolor from 'tinycolor2'
import type { PdfScreenshotAnchor, RGBAColor } from '../../annotations/types'
import { RGBAobjectToString } from '../../common-ui/components/highlightColorPicker/utils'
import { DEF_HIGHLIGHT_CSS_CLASS } from '../../in-page-ui/highlighting/constants'

export async function anchorPdfScreenshot(
    anchor: PdfScreenshotAnchor,
    documentObject: Document,
    pdfViewer: any,
    highlightColor: RGBAColor,
) {
    const viewerEl = documentObject.getElementById('viewer')
    const pageEl = viewerEl.querySelector(
        `.page[data-page-number='${anchor.pageNumber}']`,
    ) as HTMLDivElement

    const pageCanvasWrapperEl = pageEl.getElementsByClassName(
        `canvasWrapper`,
    )[0]
    const scale = pdfViewer.currentScale as number
    const anchored = document.createElement('div')
    anchored.style.position = 'absolute'
    anchored.style.left = `${anchor.position[0] * scale}px`
    anchored.style.top = `${anchor.position[1] * scale}px`
    anchored.style.width = `${anchor.dimensions[0] * scale}px`
    anchored.style.height = `${anchor.dimensions[1] * scale}px`
    anchored.style.background = `rgba(1.0, 0, 0, 0.05)`
    anchored.style.borderRadius = `6px`
    anchored.style.outlineWidth = `3px`
    anchored.style.outlineColor =
        tinycolor(highlightColor).darken(10).toHexString() + '90'
    anchored.style.outlineStyle = `solid`
    anchored.addEventListener('click', () => {
        anchor.onClickAction
    })

    anchored.classList.add(DEF_HIGHLIGHT_CSS_CLASS)
    anchored.classList.add('rectangle-highlight')
    if (anchor.annotationId == null) {
        anchored.id = 'tmpScreenshotAnchor'
    } else {
        anchored.setAttribute('data-annotation', anchor.annotationId.toString())
        anchored.setAttribute(
            'highlightColor',
            RGBAobjectToString(highlightColor),
        )
    }
    const oldAnchored = document.getElementById(
        'tmpScreenshotSelectionRectangle',
    )
    if (oldAnchored) {
        oldAnchored.replaceWith(anchored)
        return true
    } else if (pageCanvasWrapperEl) {
        pageCanvasWrapperEl.appendChild(anchored)
        return true
    }

    return false

    // return {
    //     // remove: () => {
    //     //     anchored.remove()
    //     // },
    // }
}
