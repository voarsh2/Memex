import type {
    UndoHistoryEntry,
    RenderableAnnotation,
    AnnotationClickHandler,
    HighlightRendererInterface,
} from './types'
import * as anchoring from '../../annotations'
import { getSelectionHtml } from '../../annotations/utils'
import { DEFAULT_HIGHLIGHT_COLOR } from '../../annotations/constants'
import { highlightRange } from '../../annotations/anchoring/highlighter'
import type {
    Anchor,
    AnnotationCreateData,
    PdfScreenshotAnchor,
    RGBAColor,
} from '../../annotations/types'
import { findPage as findPdfPage } from '../../annotations/anchoring/pdf.js'
import type { AutoPk } from '../../storage/types'
import { getHTML5VideoTimestamp } from '../../editor/utils'
import { retryUntil } from '../../utils/retry-until'
import delay from '../../utils/delay'
import {
    ElementStyleManipulator,
    getBaseRectHighlightStyles,
    getBaseTextHighlightStyles,
    getHoveredTextHighlightStyles,
    getSelectedRectHighlightStyles,
    getSelectedTextHighlightStyles,
} from './highlight-styles'
import { DEF_HIGHLIGHT_CSS_CLASS, DEF_RECTANGLE_CSS_CLASS } from './constants'
import { anchorPdfScreenshot } from '../../pdf/screenshots/anchoring'
import {
    RGBAStringToObject,
    RGBAobjectToString,
} from '../../common-ui/components/highlightColorPicker/utils'
import { PseudoSelection } from '../types'
import { HighlightColor } from '../../common-ui/components/highlightColorPicker/types'
import { HIGHLIGHT_COLORS_DEFAULT } from '../../common-ui/components/highlightColorPicker/constants'

const createHighlightClass = ({ id }: RenderableAnnotation): string =>
    `memex-highlight-${id}`

export interface Dependencies {
    getWindow?: () => Window | null
    getDocument?: () => Document | null
    captureException?: (err: Error) => void
    getUndoHistory?: () => Promise<UndoHistoryEntry[]>
    setUndoHistory?: (history: UndoHistoryEntry[]) => Promise<void>
    getHighlightColorSettings?: () => Promise<HighlightColor[]>
    onHighlightColorChange?: (
        cb: (nextColor: RGBAColor | string) => void,
    ) => void
    rollbackAnnotationCreation?: (annotationId: AutoPk) => void
    deleteAnnotation?: (annotationId: AutoPk) => void
    scheduleAnnotationCreation: (
        annotationData: AnnotationCreateData,
        openInEditMode?: boolean,
    ) => Promise<{ annotationId: AutoPk; createPromise: Promise<void> }>
    createHighlight?: (
        selection: PseudoSelection,
        shouldShare: boolean,
        shouldCopyShareLink: boolean,
        drawRectangle: boolean,
    ) => Promise<void>
    createHighlightExec?: (
        selection: PseudoSelection,
        shouldShare: boolean,
        drawRectangle: boolean,
        state: any,
        iframe: HTMLIFrameElement,
    ) => Promise<void>
    icons?: (iconName) => string
    isToolTipShown?: () => boolean
}

export class HighlightRenderer implements HighlightRendererInterface {
    private observer: MutationObserver
    private highlightColor: RGBAColor = DEFAULT_HIGHLIGHT_COLOR
    private activeHighlight: RenderableAnnotation | null = null
    pdfViewer
    private firstRender = true
    private watchProcessStarted = false
    private idsToCheckForRerender = []
    private annotationsToNotRerender = []
    private highlightsToRender
    private highlightsOnPage = []
    private highlightColorSettings = null

    constructor(private deps: Dependencies) {
        this.document.addEventListener(
            'click',
            this.handleOutsideHighlightClick,
        )

        this.pdfViewer = this.window['PDFViewerApplication']?.pdfViewer

        deps.onHighlightColorChange?.((nextColor: RGBAColor) => {
            this.highlightColor = nextColor

            if (this.pdfViewer) {
                const pages = [
                    this.pdfViewer.currentPageNumber - 1,
                    this.pdfViewer.currentPageNumber,
                    this.pdfViewer.currentPageNumber + 1,
                ]
                pages.forEach((pageNum) => {
                    const currentPage = this.document.querySelector(
                        `.page[data-page-number="${pageNum}"]`,
                    )
                    if (currentPage) {
                        const highlights = currentPage.getElementsByClassName(
                            'hypothesis-highlight',
                        )
                        Array.from(highlights).forEach((highlight) => {
                            if (
                                highlight.classList.contains(
                                    'rectangle-highlight',
                                )
                            ) {
                                ;(highlight as HTMLElement).style.outlineColor =
                                    RGBAobjectToString(nextColor) + '80'
                            } else {
                                ;(highlight as HTMLElement).style.backgroundColor = RGBAobjectToString(
                                    nextColor,
                                )
                            }
                        })
                    }
                })
            }

            this.pdfViewer.eventBus.on('textlayerrendered', async (evt) => {
                await new Promise((resolve) => setTimeout(resolve, 50))
                const highlightsToRender = this.highlightsOnPage
                if (highlightsToRender && highlightsToRender.length > 0) {
                    for (const highlight of highlightsToRender) {
                        const success = await this.renderHighlight(
                            {
                                id: highlight.id,
                                selector: highlight.selector,
                                color: highlight.color.id,
                            },
                            null,
                        )
                        if (success) {
                            this.idsToCheckForRerender = this.idsToCheckForRerender.filter(
                                (id) => id !== highlight.id,
                            )
                        }
                    }
                }
            })
        })
        if (this.window['PDFViewerApplication']?.pdfViewer) {
            this.changePDFReaderStyles(
                this.window['PDFViewerApplication']?.pdfViewer,
            )
        }
    }

    async componentDidMount() {
        if (this.deps.getHighlightColorSettings) {
            this.highlightColorSettings = await this.deps.getHighlightColorSettings()
        } else {
            this.highlightColorSettings = HIGHLIGHT_COLORS_DEFAULT
        }
    }

    private changePDFReaderStyles = (pdfViewer) => {
        const pdfReaderToolbar = this.deps
            .getDocument()
            .querySelector('#toolbarViewer') as HTMLElement
        const outlineView = this.deps
            .getDocument()
            .querySelector('#outlineView') as HTMLElement

        pdfReaderToolbar.style.background = '#313239'
        pdfReaderToolbar.style.height = '40px'
        pdfReaderToolbar.style.display = 'flex'
        pdfReaderToolbar.style.alignItems = 'center'
        pdfReaderToolbar.style.justifyContent = 'space-between'

        // modify height of toolbarcontainer
        const viewerContainer = this.deps
            .getDocument()
            .querySelector('#viewerContainer') as HTMLElement
        viewerContainer.style.marginTop = '15px'

        // modify position of sidebarContainer
        const sidebarContainer = this.deps
            .getDocument()
            .querySelector('#sidebarContainer') as HTMLElement
        sidebarContainer.style.marginTop = '10px'

        // remove unnecessary icons
        outlineView.remove()
        pdfReaderToolbar.querySelector('#openFile').remove()
        pdfReaderToolbar.querySelector('#viewBookmark').remove()

        //Add new buttons for making rectangle annotations
        const icon = this.deps.icons('rectangleDraw')
        const rectangleIcon = document.createElement('img')
        rectangleIcon.src = icon
        rectangleIcon.style.width = '20px'
        rectangleIcon.style.height = '20px'
        const toolbarViewerRight = pdfReaderToolbar.querySelector(
            '#toolbarViewerRight',
        ) as HTMLElement
        toolbarViewerRight.style.display = 'flex'
        toolbarViewerRight.style.alignItems = 'center'
        toolbarViewerRight.style.gap = '10px'
        const rectangleButton = document.createElement('button')
        rectangleButton.textContent = 'Draw rectangle'
        rectangleButton.classList.add('toolbarButton')
        rectangleButton.style.width = 'fit-content'
        rectangleButton.style.whiteSpace = 'nowrap'
        rectangleButton.style.display = 'flex'
        rectangleButton.style.alignItems = 'center'
        rectangleButton.style.gap = '5px'
        rectangleButton.onclick = () => {
            this.deps.createHighlight(null, null, null, true)
        }
        rectangleButton.prepend(rectangleIcon)
        toolbarViewerRight.prepend(rectangleButton)
    }

    private get document(): Document {
        return this.deps.getDocument?.() ?? document
    }

    private get window(): Window {
        return this.deps.getWindow?.() ?? window
    }

    private handleOutsideHighlightClick = async (e: MouseEvent) => {
        if (
            e.target === this.document.getElementById('memex-sidebar-container')
        ) {
            return
        }

        const allHighlights = this.document.querySelectorAll(
            `.${DEF_HIGHLIGHT_CSS_CLASS}`,
        )

        // If the click actually was a click on one of the highlights, exit early
        for (const highlightEl of Array.from(allHighlights)) {
            if (e.target === highlightEl) {
                return
            }
        }

        if (this.activeHighlight != null) {
            this.removeSelectedHighlights()
        }
    }

    getYoutubeTimeestampsandTranscriptfromSelection() {
        const selection = document.getSelection()
        const resultArray = []

        for (let i = 0; i < selection.rangeCount; i++) {
            const range = selection.getRangeAt(i)
            const commonAncestor = range.commonAncestorContainer

            // Step 1: Find the parents with the class "segment"
            let parents = []
            let nodeIterator = document.createNodeIterator(
                commonAncestor,
                NodeFilter.SHOW_ELEMENT,
                {
                    acceptNode: (node) =>
                        (node as HTMLElement).classList.contains('segment')
                            ? NodeFilter.FILTER_ACCEPT
                            : NodeFilter.FILTER_REJECT,
                },
            )

            let currentNode = nodeIterator.nextNode()
            while (currentNode) {
                if (range.intersectsNode(currentNode)) {
                    parents.push(currentNode)
                }
                currentNode = nodeIterator.nextNode()
            }

            // Step 2: Traverse the parents and extract information
            for (const parent of parents) {
                const timestamp = parent.querySelector('.segment-timestamp')
                const textElement = parent.querySelector('.segment-text')

                if (timestamp && textElement) {
                    resultArray.push({
                        timestamp: timestamp.textContent.trim(),
                        text: textElement.textContent.trim(),
                    })
                }
            }
        }

        return resultArray
    }

    saveAndRenderHighlight: HighlightRendererInterface['saveAndRenderHighlight'] = async (
        params,
    ) => {
        const selection = params.getSelection
        const fullPageUrl = await params.getFullPageUrl()
        this.pdfViewer = this.window['PDFViewerApplication']?.pdfViewer

        // TODO: simplify conditions related to timestamp + annot data. Quite difficult to work thru and reason about. i.e., bug prone
        // Enable support for any kind of HTML 5 video using annotation keyboard shortcuts to make notes without opening the sidebar and notes field first
        let videoTimeStampForComment: string | null
        const [videoURLWithTime, humanTimestamp] = getHTML5VideoTimestamp()

        if (videoURLWithTime != null) {
            videoTimeStampForComment = `<a class="youtubeTimestamp" href="${videoURLWithTime}">${humanTimestamp}</a>`
        }

        if (
            (!selection || selection.isCollapsed) &&
            videoTimeStampForComment == null &&
            params.screenshotAnchor == null
        ) {
            return null
        }

        let anchor: Anchor = params.anchor

        if (!anchor) {
            if (
                params.screenshotAnchor != null ||
                (selection && selection.anchorNode)
            ) {
                // Fix bug where you can't select Youtube context menu annotations twice
                const selectionItems =
                    selection?.anchorNode.childNodes ?? undefined
                const lastSelectionItem = selectionItems
                    ? (selectionItems[
                          selectionItems?.length - 1
                      ] as HTMLElement)
                    : null

                if (
                    (lastSelectionItem &&
                        lastSelectionItem.classList &&
                        lastSelectionItem.classList.contains('ytp-popup')) ||
                    (selection?.toString().length === 0 &&
                        fullPageUrl.includes('youtube.com/watch'))
                ) {
                    anchor = undefined
                } else if (params.screenshotAnchor != null) {
                    anchor = params.screenshotAnchor
                } else {
                    const quote = getSelectionHtml(selection)
                    const descriptor = await anchoring.selectionToDescriptor({
                        _document: this.document,
                        _window: this.window,
                        isPdf: this.pdfViewer != null,
                        selection,
                    })
                    anchor = { quote, descriptor }
                }
            }
        }

        const now = new Date()

        if (this.deps.getHighlightColorSettings) {
            this.highlightColorSettings = await this.deps.getHighlightColorSettings()
        }
        if (!this.highlightColorSettings) {
            this.highlightColorSettings = HIGHLIGHT_COLORS_DEFAULT
        }

        // TODO: Clean up all these conditions surrounding selector, body, comment fields
        let body
        if (params.screenshotAnchor != null) {
            const imageId = await params.imageSupport.generateImageId()
            let image = params.screenshotImage.toDataURL('image/jpeg')
            body = `<div><img src="${image}" remoteid="${imageId}"/></div>`
        } else {
            body = anchor ? anchor.quote : undefined
        }

        const hasSelectedText =
            anchor && anchor.quote ? anchor.quote.length : false

        let selector

        if (hasSelectedText) {
            selector = anchor
        } else if (params.screenshotAnchor) {
            selector = params.screenshotAnchor
        } else if (videoTimeStampForComment) {
            selector = videoTimeStampForComment
        }

        let colorToRenderAndSave = null
        if (params.highlightColor) {
            colorToRenderAndSave = params.highlightColor
        }

        const {
            annotationId,
            createPromise,
        } = await this.deps.scheduleAnnotationCreation(
            {
                fullPageUrl,
                body:
                    hasSelectedText || params.screenshotAnchor != null
                        ? body
                        : undefined,
                comment:
                    hasSelectedText || params.screenshotAnchor != null
                        ? ''
                        : videoTimeStampForComment
                        ? videoTimeStampForComment
                        : undefined,
                selector,
                shouldShare: params.shouldShare,
                shouldCopyShareLink: params.shouldCopyShareLink,
                creator: params.currentUser,
                createdWhen: now.getTime(),
                updatedWhen: now.getTime(),
                color: colorToRenderAndSave,
            },
            params.openInEditMode,
        )

        const handleAnnotCreateError = (err: Error) => {
            this.removeAnnotationHighlight({ id: annotationId })
            this.deps.rollbackAnnotationCreation?.(annotationId)
        }

        try {
            window.getSelection().empty()

            await this.renderHighlight(
                {
                    id: annotationId,
                    selector,
                    color: colorToRenderAndSave,
                },
                params.onClick,
                { isPdf: this.pdfViewer != null },
            )

            await this.createUndoHistoryEntry(
                window.location.href,
                'annotation',
                annotationId,
            )

            createPromise.catch(handleAnnotCreateError)
            const highlight = {
                id: annotationId,
                selector,
            }
            this.highlightsOnPage.push(highlight)
            return { annotationId, createPromise }
        } catch (err) {
            handleAnnotCreateError(err)
            throw err
        }
    }

    private createUndoHistoryEntry = async (
        url: string,
        type: 'annotation' | 'pagelistEntry',
        id: AutoPk,
    ) => {
        if (!this.deps.getUndoHistory || !this.deps.setUndoHistory) {
            return
        }
        const undoHistory = await this.deps.getUndoHistory()
        undoHistory.unshift({ url, type, id })
        await this.deps.setUndoHistory(undoHistory)
    }

    renderHighlight: HighlightRendererInterface['renderHighlight'] = async (
        highlight,
        onClick,
        { isPdf } = this.pdfViewer,
    ) => {
        let wasHighlightAnchored = false
        const highlightColor =
            this.highlightColorSettings?.find(
                (color) => color.id === highlight?.color,
            ) ?? this.highlightColorSettings[0]

        if (highlight && highlight.selector?.dimensions) {
            try {
                const anchor: PdfScreenshotAnchor = {
                    pageNumber: highlight.selector.pageNumber,
                    position: highlight.selector.position,
                    dimensions: highlight.selector.dimensions,
                    annotationId: highlight.id,
                    onClickAction: onClick,
                }
                const anchorSuccessful = anchorPdfScreenshot(
                    anchor,
                    this.deps.getDocument(),
                    this.pdfViewer,
                    highlightColor,
                )

                this.attachMouseEventListenersToNewHighlights(
                    highlight,
                    onClick,
                )
                return anchorSuccessful
            } catch (e) {
                return false
            }
        }
        if (!highlight?.selector?.descriptor?.content) {
            return false
        }

        try {
            const descriptor = highlight.selector.descriptor
            const range = await retryUntil(
                () =>
                    anchoring.descriptorToRange({
                        isPdf: isPdf,
                        descriptor,
                        _window: this.window,
                        _document: this.document,
                    }),
                (range) => range !== null,
                {
                    intervalMiliseconds: 1000,
                    timeoutMiliseconds: 5000,
                },
            )

            const highlightedElements = highlightRange(
                range,
                highlightColor,
                !!this.pdfViewer,
                highlight.id,
            )
            for (let highlightEl of highlightedElements) {
                if (highlight.id == null) {
                    highlightEl.id = 'tmpAnnotationAnchor'
                } else {
                    highlightEl.classList.add(createHighlightClass(highlight))
                }
                // if (highlightEl.parentNode.nodeName === 'A') {
                //     highlightEl.style['color'] = '#3366cc'
                // }
            }

            if (highlightedElements.length) {
                this.attachMouseEventListenersToNewHighlights(
                    highlight,
                    onClick,
                )
            }

            if (highlightedElements && highlightedElements.length > 0) {
                wasHighlightAnchored = true
                // this.watchForRerenders([highlight], onClick)
            }

            // If highlight we're rendering is the active highlight, ensure to set selected styles
            if (this.activeHighlight?.id === highlight.id) {
                this.selectHighlight(highlight)
            }
        } catch (e) {
            this.deps.captureException?.(e)
            console.error(e)
        } finally {
            return wasHighlightAnchored
        }
    }

    /**
     * Given an array of highlight objects, highlights all of them.
     */
    renderHighlights: HighlightRendererInterface['renderHighlights'] = async (
        highlights,
        onClick,
        opts,
    ) => {
        const prevHighlights = this.document.querySelectorAll(
            `.${DEF_HIGHLIGHT_CSS_CLASS}`,
        )
        if (opts?.removeExisting) {
            prevHighlights.forEach((highlight) => {
                const annotationId = highlight.getAttribute('data-annotation')

                if (!highlights.some((h) => h.id === annotationId)) {
                    this._removeHighlight(highlight)
                }
            })
        }

        if (
            !this.highlightColorSettings &&
            this.deps.getHighlightColorSettings
        ) {
            this.highlightColorSettings = await this.deps.getHighlightColorSettings()
        }

        if (!this.highlightColorSettings) {
            this.highlightColorSettings = HIGHLIGHT_COLORS_DEFAULT
        }

        prevHighlights.forEach((highlight) => {
            const annotationId = highlight.getAttribute('data-annotation')

            if (!highlights.some((h) => h.id === annotationId)) {
                highlights = highlights.filter((h) => h.id !== annotationId)
            }
        })
        // there is a race condition that sometimes happened on PDF load where the function was executed before the highlights were available
        const checksIfHighlightsLoaded = async () => {
            if (highlights && highlights?.length === 0) {
                return false
            }
            this.highlightsOnPage = highlights
            return true
        }
        let attempts = 0
        const maxAttempts = 50

        while (!(await checksIfHighlightsLoaded()) && attempts < maxAttempts) {
            await new Promise((resolve) =>
                setTimeout(resolve, attempts > 20 ? 200 : 50),
            )
            attempts++
        }
        if (highlights && highlights?.length === 0) {
            this.highlightsOnPage = []
            this.watchForRerenders(null, onClick)
        }

        const pdfViewer = this.window['PDFViewerApplication']?.pdfViewer

        if (!pdfViewer && this.window.location.href.includes('.pdf')) {
            return
        }

        if (pdfViewer) {
            pdfViewer.eventBus.on('pagerendered', async (evt) => {
                await new Promise((resolve) => setTimeout(resolve, 500))
                const highlightsToRender = this.highlightsOnPage

                if (highlightsToRender && highlightsToRender.length > 0) {
                    for (const highlight of highlightsToRender) {
                        const success = await this.renderHighlight(
                            {
                                id: highlight.id,
                                selector: highlight.selector,
                                color: highlight.color.id,
                            },
                            onClick,
                        )
                        if (success) {
                            this.idsToCheckForRerender = this.idsToCheckForRerender.filter(
                                (id) => id !== highlight.id,
                            )
                        }
                    }
                }
            })
        }

        const enabledSites = ['notion.so', 'notion.site']
        const delayRender =
            (enabledSites.some((site) =>
                this.window.location.href.includes(site),
            ) ||
                pdfViewer) &&
            this.firstRender
        if (highlights && !highlights.length) {
            return
        }

        if (this.firstRender) {
            await new Promise((resolve) => setTimeout(resolve, 1000))
        }

        // this entire section checks for existing highlights with the same ID and only renderes new ones
        let itemsNotToRerender = []
        let annotationsToNotRerender = []

        let canvasWrapperItems: any
        let itemsToRemove = []

        if (pdfViewer) {
            const currentPage = pdfViewer.currentPageNumber

            for (let i = currentPage - 4; i <= currentPage + 4; i++) {
                const grandParentItem = this.document.querySelector(
                    `.page[data-page-number="${i}"]`,
                )

                if (grandParentItem) {
                    const canvasWrapper = grandParentItem.getElementsByClassName(
                        'canvasWrapper',
                    )[0]

                    const textLayer = grandParentItem.getElementsByClassName(
                        'textLayer',
                    )[0]
                    this.highlightsToRender = highlights

                    if (canvasWrapper) {
                        canvasWrapperItems = canvasWrapper?.querySelectorAll(
                            '.hypothesis-highlight',
                        )
                        if (canvasWrapperItems) {
                            for (const itemElement of Array.from(
                                canvasWrapperItems,
                            )) {
                                let item = itemElement as HTMLElement
                                if (item.id === 'tmpScreenshotAnchor') {
                                    itemsToRemove.push(item)
                                } else {
                                    let annotationUnifiedId = item.getAttribute(
                                        'data-annotation',
                                    )
                                    if (
                                        annotationUnifiedId &&
                                        !annotationsToNotRerender.includes(
                                            annotationUnifiedId,
                                        )
                                    ) {
                                        annotationsToNotRerender.push(
                                            annotationUnifiedId,
                                        )
                                    }
                                }
                            }
                        }
                    }
                    if (textLayer && textLayer.children.length > 0) {
                        for (const itemElement of Array.from(
                            textLayer.children,
                        )) {
                            let itemParent = itemElement as HTMLElement
                            for (const item of Array.from(
                                itemParent.children,
                            )) {
                                if (
                                    item.classList.contains(
                                        DEF_HIGHLIGHT_CSS_CLASS,
                                    )
                                ) {
                                    if (item.id === 'tmpScreenshotAnchor') {
                                        itemsToRemove.push(item)
                                    } else {
                                        let annotationUnifiedId = item.getAttribute(
                                            'data-annotation',
                                        )
                                        if (
                                            annotationUnifiedId &&
                                            !annotationsToNotRerender.includes(
                                                annotationUnifiedId,
                                            )
                                        ) {
                                            annotationsToNotRerender.push(
                                                annotationUnifiedId,
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                itemsNotToRerender = annotationsToNotRerender
            }
        }

        setTimeout(async () => {
            const checkPagesLoaded = async () => {
                if (pdfViewer == null) {
                    return false
                }
                this.pdfViewer = pdfViewer
                const currentPage = pdfViewer.currentPageNumber
                const page = pdfViewer._pages[currentPage - 1]
                if (page == null) {
                    return false
                }
                return page && page.renderingState === 3
            }

            if (this.pdfViewer) {
                let attempts = 0
                const maxAttempts = 100
                while (
                    !(await checkPagesLoaded()) &&
                    this.firstRender &&
                    attempts < maxAttempts
                ) {
                    attempts++
                    await new Promise((resolve) => setTimeout(resolve, 50))
                }
            }
            this.firstRender = false

            let highlightsToRender = highlights.filter((highlight) => {
                return (
                    !itemsNotToRerender.includes(highlight.id.toString()) &&
                    highlight.selector != null
                )
            })

            if (pdfViewer) {
                await new Promise((resolve) => setTimeout(resolve, 3000))
            }

            await Promise.all(
                highlightsToRender.map(async (highlight) => {
                    // this is here to prevent the unanchoring of highlights on notion
                    let highlightAnchored = await this.renderHighlight(
                        {
                            id: highlight.id,
                            selector: highlight.selector,
                            color: highlight.color,
                        },
                        onClick,
                        { isPdf: pdfViewer != null, ...opts },
                    )

                    if (!highlightAnchored) {
                        this.idsToCheckForRerender.push(highlight.id)
                    } else {
                        if (itemsToRemove.length > 0) {
                            for (let itemToRemove of itemsToRemove) {
                                if (
                                    itemToRemove.id === 'tmpScreenshotAnchor' ||
                                    itemToRemove.id === 'tmpAnnotationAnchor'
                                ) {
                                    itemToRemove.parentNode.removeChild(
                                        itemToRemove,
                                    )
                                    const index = itemsToRemove.indexOf(
                                        itemToRemove,
                                    )
                                    if (index > -1) {
                                        itemsToRemove.splice(index, 1)
                                    }
                                }
                            }
                        }
                    }

                    if (!pdfViewer) {
                        let attempt = 0
                        while (!highlightAnchored && attempt < 10) {
                            attempt++
                            highlightAnchored = await this.renderHighlight(
                                {
                                    id: highlight.id,
                                    selector: highlight.selector,
                                    color: highlight.color,
                                },
                                onClick,
                                { isPdf: pdfViewer != null, ...opts },
                            )

                            await delay(500)
                        }

                        while (
                            !highlightAnchored &&
                            attempt >= 10 &&
                            attempt <= 100
                        ) {
                            attempt++
                            highlightAnchored = await this.renderHighlight(
                                {
                                    id: highlight.id,
                                    selector: highlight.selector,
                                    color: highlight.color,
                                },
                                onClick,
                                { isPdf: pdfViewer != null, ...opts },
                            )

                            await delay(2000)
                        }
                    }
                }),
            )
            if (delayRender) {
                await delay(3000)
            }
        }, 0)

        this.highlightsToRender = []
        this.annotationsToNotRerender = []

        if (
            highlights.length > 0 &&
            pdfViewer &&
            !opts?.dontWatchForRerenders
        ) {
            this.watchForRerenders(highlights, onClick)
        }
    }

    // PDFjs viewer un/loads pages as you scroll through larger docs, thus highlights need to be checked and re-rendered
    private watchForRerenders = (
        highlights: RenderableAnnotation[],
        onClick: AnnotationClickHandler,
    ) => {
        const pdfViewer = this.window['PDFViewerApplication']?.pdfViewer
        if (!pdfViewer) {
            return
        }

        if (this.observer) {
            this.observer.disconnect()
        }

        this.observer = new MutationObserver((mutationsList, observer) => {
            for (let mutation of mutationsList) {
                if (mutation.removedNodes.length > 0) {
                    mutation.removedNodes.forEach((node) => {
                        if (
                            node.constructor.name ===
                            document.createElement('div').constructor.name
                        ) {
                            let nodeVar = node as HTMLElement
                            if (
                                nodeVar.className === 'textLayer' ||
                                nodeVar.className === 'canvasWrapper'
                            ) {
                                if (nodeVar.className === 'textLayer') {
                                    Array.from(nodeVar.children).forEach(
                                        (childElement) => {
                                            let child = childElement as HTMLElement

                                            if (child.children.length > 0) {
                                                Array.from(
                                                    child.children,
                                                ).forEach(
                                                    (grandChildElement) => {
                                                        let grandChild = grandChildElement as HTMLElement
                                                        if (
                                                            grandChild.classList.contains(
                                                                DEF_HIGHLIGHT_CSS_CLASS,
                                                            )
                                                        ) {
                                                            const id = grandChild.getAttribute(
                                                                'data-annotation',
                                                            )
                                                            if (
                                                                id &&
                                                                !this.idsToCheckForRerender.includes(
                                                                    id,
                                                                )
                                                            ) {
                                                                this.idsToCheckForRerender.push(
                                                                    id,
                                                                )
                                                            }
                                                        }
                                                    },
                                                )
                                            }
                                        },
                                    )
                                }
                                if (nodeVar.className === 'canvasWrapper') {
                                    Array.from(nodeVar.children).forEach(
                                        (child) => {
                                            if (
                                                (child instanceof
                                                    HTMLDivElement ||
                                                    child instanceof
                                                        HTMLElement) &&
                                                child.classList.contains(
                                                    DEF_HIGHLIGHT_CSS_CLASS,
                                                )
                                            ) {
                                                const id = child.getAttribute(
                                                    'data-annotation',
                                                )

                                                if (
                                                    id &&
                                                    !this.idsToCheckForRerender.includes(
                                                        id,
                                                    )
                                                ) {
                                                    this.idsToCheckForRerender.push(
                                                        id,
                                                    )
                                                }
                                            }
                                        },
                                    )
                                }
                            }
                        }
                    })
                }
            }
        })
        if (pdfViewer) {
            pdfViewer.eventBus.on('pagechanging', async (evt) => {
                await new Promise((resolve) => setTimeout(resolve, 50))
                const highlightsToRender = this.highlightsOnPage.filter(
                    (highlight) =>
                        this.idsToCheckForRerender.includes(highlight.id),
                )

                if (highlightsToRender && highlightsToRender.length > 0) {
                    for (const highlight of highlightsToRender) {
                        const success = await this.renderHighlight(
                            {
                                id: highlight.id,
                                selector: highlight.selector,
                                color: highlight.color.id,
                            },
                            onClick,
                        )
                        if (success) {
                            this.idsToCheckForRerender = this.idsToCheckForRerender.filter(
                                (id) => id !== highlight.id,
                            )
                        }
                    }
                }
            })
        }

        if (pdfViewer) {
            pdfViewer.eventBus.on('textlayerrendered', async (evt) => {
                await new Promise((resolve) => setTimeout(resolve, 50))
                const highlightsToRender = this.highlightsOnPage.filter(
                    (highlight) =>
                        this.idsToCheckForRerender.includes(highlight.id),
                )

                if (highlightsToRender && highlightsToRender.length > 0) {
                    for (const highlight of highlightsToRender) {
                        const success = await this.renderHighlight(
                            {
                                id: highlight.id,
                                selector: highlight.selector,
                                color: highlight.color.id,
                            },
                            onClick,
                        )
                        if (success) {
                            this.idsToCheckForRerender = this.idsToCheckForRerender.filter(
                                (id) => id !== highlight.id,
                            )
                        }
                    }
                }
            })
        }

        if (pdfViewer) {
            pdfViewer.eventBus.on('scalechanging', async (evt) => {
                await new Promise((resolve) => setTimeout(resolve, 1000))
                const prevHighlights = this.document.querySelectorAll(
                    `.${DEF_HIGHLIGHT_CSS_CLASS}`,
                )
                prevHighlights.forEach((highlight) =>
                    this._removeHighlight(highlight),
                )
                const highlightsToRender = this.highlightsOnPage // assuming `highlights` contains all highlights

                if (highlightsToRender && highlightsToRender.length > 0) {
                    for (const highlight of highlightsToRender) {
                        let success = await this.renderHighlight(
                            {
                                id: highlight.id,
                                selector: highlight.selector,
                                color: highlight.color.id,
                            },
                            onClick,
                        )
                        let retries
                        while (!success && retries < 100) {
                            console.error(
                                `Failed to re-render highlight, trying again: ${highlight.id}`,
                            )
                            success = await this.renderHighlight(
                                {
                                    id: highlight.id,
                                    selector: highlight.selector,
                                    color: highlight.color.id,
                                },
                                onClick,
                            )
                            retries++
                            await new Promise((resolve) =>
                                setTimeout(resolve, 200),
                            )
                        }
                    }
                }
            })
        }

        this.observer.observe(pdfViewer.viewer, {
            attributes: true,
            childList: true,
            subtree: true,
        })
    }

    private scrollToHighlight = async ({
        id,
        selector,
    }: RenderableAnnotation) => {
        const pdfViewerApp = this.window['PDFViewerApplication']
        const pdfViewer = pdfViewerApp?.pdfViewer

        if (pdfViewer) {
            if (selector?.descriptor?.content != null) {
                const position = selector?.descriptor.content.find(
                    (s) => s.type === 'TextPositionSelector',
                )
                if (position?.start == null) {
                    return
                }

                const { index: pageIndex } = await findPdfPage(
                    position.start,
                    () => pdfViewer,
                )
                if (pageIndex != null && pdfViewerApp.page !== pageIndex + 1) {
                    pdfViewerApp.page = pageIndex + 1
                }
            } else if (selector.dimensions != null) {
                if (pdfViewerApp.page !== selector.pageNumber) {
                    pdfViewerApp.page = selector.pageNumber
                }
            }
        }

        const $highlight = this.document.querySelector(
            `.${DEF_HIGHLIGHT_CSS_CLASS}[data-annotation="${id}"]`,
        ) as HTMLElement

        if ($highlight) {
            $highlight.scrollIntoView({ behavior: 'smooth', block: 'center' })
        } else {
            console.error('MEMEX: Oops, no highlight found to scroll to')
        }
    }

    /**
     * Scrolls the annotation card into ivew of the given annotation on the current page.
     */
    private scrollCardIntoView = ({ id }: RenderableAnnotation) => {
        const baseClass = 'AnnotationBox'
        const highlights = this.document.getElementById(
            'memex-sidebar-container',
        )

        if (!highlights) {
            return
        }

        const highlight = highlights.shadowRoot.getElementById(id.toString())

        highlight?.scrollIntoView({ behavior: 'smooth', block: 'center' })

        // for (let item of highlights) {
        //     if (item.getAttribute('key') === url) {
        //         item.scrollIntoView({ behavior: 'smooth', block: 'center' })
        //     }
        // }
    }
    /**
     * Given an annotation object, highlights that text and removes other highlights
     * from the page.
     */
    highlightAndScroll: HighlightRendererInterface['highlightAndScroll'] = async (
        annotation,
    ) => {
        if (!this.activeHighlight) {
            this.activeHighlight = annotation
        }
        // this.removeSelectedHighlights(annotation)
        // this.resetHighlightsStyles()

        if (this.activeHighlight) {
            this.removeSelectedHighlights()
        }
        this.selectHighlight(annotation)
        await this.scrollToHighlight(annotation)
    }

    /**
     * Attaches event listeners to the highlights for hovering/focusing on the
     * annotation in sidebar.
     */
    private attachMouseEventListenersToNewHighlights = (
        highlight: RenderableAnnotation,
        onClick: AnnotationClickHandler,
    ) => {
        const newHighlights = this.document.querySelectorAll(
            `.${DEF_HIGHLIGHT_CSS_CLASS}:not([data-annotation])`,
        )

        newHighlights.forEach((highlightEl: HTMLElement) => {
            highlightEl.dataset.annotation = highlight.id.toString()

            if (highlightEl.parentNode.nodeName === 'A') {
                highlightEl.style['color'] = '#3366cc'
            }

            const clickListener = async (e: MouseEvent) => {
                // Let anchors behave as normal
                const parentNode = (e.target as HTMLElement)?.parentNode
                if (
                    parentNode?.nodeName?.toLowerCase() === 'a' &&
                    (parentNode as HTMLAnchorElement)?.href.length
                ) {
                    return
                }

                e.preventDefault()
                if (!(e.target as HTMLElement).dataset.annotation) {
                    return
                }
                this.removeSelectedHighlights(true)
                // make sure to remove all other selections before selecting the new one
                this.selectHighlight(highlight)
                this.scrollCardIntoView(highlight)
                await onClick({
                    annotationId: highlight.id,
                    openInEdit: e.getModifierState('Shift'),
                })
            }

            highlightEl.addEventListener('click', clickListener, false)

            const mouseenterListener = (e: MouseEvent) => {
                if (
                    !(e.target as HTMLElement).dataset?.annotation ||
                    (e.target as HTMLElement).dataset?.annotation ===
                        this.activeHighlight?.id
                ) {
                    return
                }
                this.hoverOverHighlight(highlight)
            }
            highlightEl.addEventListener(
                'mouseenter',
                mouseenterListener,
                false,
            )

            const mouseleaveListener = (e: MouseEvent) => {
                if (
                    !(e.target as HTMLElement).dataset?.annotation ||
                    (e.target as HTMLElement).dataset?.annotation ===
                        this.activeHighlight?.id
                ) {
                    return
                }
                this.removeHoveredHighlights(highlight)
            }
            highlightEl.addEventListener(
                'mouseleave',
                mouseleaveListener,
                false,
            )
        })
    }

    private hoverOverHighlight = ({ id }: RenderableAnnotation) => {
        // Make the current annotation as a "medium" highlight.
        const highlights = this.document.querySelectorAll<HTMLElement>(
            `.${DEF_HIGHLIGHT_CSS_CLASS}[data-annotation="${id}"]`,
        )
        this.pdfViewer = this.window['PDFViewerApplication']?.pdfViewer

        highlights.forEach((highlight) => {
            const highlightStyles = new ElementStyleManipulator(highlight)
            const isLink = highlight.parentNode.nodeName === 'A'
            let existingHighlightColor: any = highlight.getAttribute(
                'highlightColor',
            )

            let highlightcolor =
                this.highlightColorSettings.find((color: HighlightColor) => {
                    return color.id === existingHighlightColor
                })?.color ?? DEFAULT_HIGHLIGHT_COLOR

            // existingHighlightColor = RGBAStringToObject(existingHighlightColor)
            if (
                !highlightStyles.containsStyles(
                    getSelectedTextHighlightStyles(
                        highlightcolor,
                        this.pdfViewer,
                        isLink,
                    ),
                )
            ) {
                highlightStyles.addStyles(
                    getHoveredTextHighlightStyles(
                        highlightcolor,
                        this.pdfViewer,
                        isLink,
                    ),
                )
            }
            if (highlight.parentNode.nodeName === 'A') {
                highlight.style['color'] = '#3366cc'
            }
        })
    }

    /**
     * Removes the medium class from all the highlights making them light.
     */
    private removeHoveredHighlights = ({ id }: RenderableAnnotation) => {
        const highlights = this.document.querySelectorAll<HTMLElement>(
            `.${DEF_HIGHLIGHT_CSS_CLASS}[data-annotation="${id}"]`,
        )

        highlights.forEach((highlight) => {
            let existingHighlightColor = highlight.getAttribute(
                'highlightColor',
            )

            let highlightcolor =
                this.highlightColorSettings.find((color: HighlightColor) => {
                    return color.id === existingHighlightColor
                })?.color ?? DEFAULT_HIGHLIGHT_COLOR

            const highlightStyles = new ElementStyleManipulator(highlight)
            const isLink = highlight.parentNode.nodeName === 'A'

            // Only replace styles if not selected
            if (
                !highlightStyles.containsStyles(
                    getSelectedTextHighlightStyles(
                        highlightcolor,
                        !!this.pdfViewer,
                        isLink,
                    ),
                )
            ) {
                highlightStyles.replaceStyles(
                    getHoveredTextHighlightStyles(
                        highlightcolor,
                        !!this.pdfViewer,
                        isLink,
                    ),
                    getBaseTextHighlightStyles(
                        highlightcolor,
                        !!this.pdfViewer,
                        isLink,
                    ),
                )
                // highlight.classList.remove('hoveredHighlight')
            }
        })
    }

    /**
     * Makes the highlight a dark highlight.
     */
    private selectHighlight = (annotation: RenderableAnnotation) => {
        if (
            this.activeHighlight != null &&
            this.activeHighlight.id === annotation.id
        ) {
            return
        }
        this.activeHighlight = annotation

        const highlights = this.document.querySelectorAll<HTMLElement>(
            `[data-annotation="${annotation.id}"]`,
        )

        highlights.forEach((highlight) => {
            let existingHighlightColor: any = highlight.getAttribute(
                'highlightColor',
            )

            let highlightcolor =
                this.highlightColorSettings.find((color: HighlightColor) => {
                    return color.id === existingHighlightColor
                })?.color ?? DEFAULT_HIGHLIGHT_COLOR

            let prevStyles: Partial<CSSStyleDeclaration>
            let nextStyles: Partial<CSSStyleDeclaration>
            const highlightStyles = new ElementStyleManipulator(highlight)

            if (
                highlight.classList.contains(DEF_HIGHLIGHT_CSS_CLASS) &&
                !highlight.classList.contains(DEF_RECTANGLE_CSS_CLASS)
            ) {
                const isLink = highlight.parentNode.nodeName === 'A'
                prevStyles = getHoveredTextHighlightStyles(
                    highlightcolor,
                    !!this.pdfViewer,
                )
                nextStyles = getSelectedTextHighlightStyles(
                    highlightcolor,
                    !!this.pdfViewer,
                    isLink,
                )
            } else {
                prevStyles = getBaseRectHighlightStyles(
                    highlightcolor,
                    !!this.pdfViewer,
                )
                nextStyles = getSelectedRectHighlightStyles(
                    highlightcolor,
                    !!this.pdfViewer,
                )
            }

            highlightStyles.replaceStyles(prevStyles, nextStyles)
            highlight.classList.add('selectedAnnotation')
        })
    }

    private removeSelectedHighlights = (forceRemove?: boolean) => {
        let isToolTipShown = null
        try {
            isToolTipShown = this.deps.isToolTipShown()
        } catch (e) {
            console.log(e)
        }

        if (isToolTipShown && !forceRemove) {
            return
        }

        this.activeHighlight = null
        const highlights = this.document.querySelectorAll<HTMLElement>(
            `.selectedAnnotation`,
        )

        highlights.forEach((highlight) => {
            let existingHighlightColor: any = highlight.getAttribute(
                'highlightColor',
            )
            let highlightcolor =
                this.highlightColorSettings.find((color: HighlightColor) => {
                    return color.id === existingHighlightColor
                })?.color ?? DEFAULT_HIGHLIGHT_COLOR

            // existingHighlightColor = RGBAStringToObject(existingHighlightColor)

            highlight.classList.remove('selectedAnnotation')
            let prevStyles: Partial<CSSStyleDeclaration>
            let nextStyles: Partial<CSSStyleDeclaration>
            const highlightStyles = new ElementStyleManipulator(highlight)
            const isLink = highlight.parentNode.nodeName === 'A'

            if (
                highlight.classList.contains(DEF_HIGHLIGHT_CSS_CLASS) &&
                !highlight.classList.contains(DEF_RECTANGLE_CSS_CLASS)
            ) {
                prevStyles = getSelectedTextHighlightStyles(
                    highlightcolor,
                    !!this.pdfViewer,
                    isLink,
                )
                nextStyles = getBaseTextHighlightStyles(
                    highlightcolor,
                    !!this.pdfViewer,
                    isLink,
                )
            } else {
                prevStyles = getSelectedRectHighlightStyles(
                    highlightcolor,
                    !!this.pdfViewer,
                )
                nextStyles = getBaseRectHighlightStyles(
                    highlightcolor,
                    !!this.pdfViewer,
                )
            }

            highlightStyles.replaceStyles(prevStyles, nextStyles)
        })
    }
    /**
     * Return highlights to normal state
     */
    resetHighlightsStyles: HighlightRendererInterface['resetHighlightsStyles'] = () => {
        const highlights = this.document.querySelectorAll<HTMLElement>(
            `[data-annotation]`,
        )

        highlights.forEach((highlight) => {
            let prevStyles: Partial<CSSStyleDeclaration>[]
            let nextStyles: Partial<CSSStyleDeclaration>
            const highlightStyles = new ElementStyleManipulator(highlight)
            let existingHighlightColor: any = highlight.getAttribute(
                'highlightColor',
            )

            let highlightcolor =
                this.highlightColorSettings.find((color: HighlightColor) => {
                    return color.id === existingHighlightColor
                })?.color ?? DEFAULT_HIGHLIGHT_COLOR

            if (
                highlight.classList.contains(DEF_HIGHLIGHT_CSS_CLASS) &&
                !highlight.classList.contains(DEF_RECTANGLE_CSS_CLASS)
            ) {
                const isLink = highlight.parentNode.nodeName === 'A'

                // existingHighlightColor = RGBAStringToObject(
                //     existingHighlightColor,
                // )

                prevStyles = [
                    getHoveredTextHighlightStyles(
                        highlightcolor,
                        !!this.pdfViewer,
                        isLink,
                    ),
                    getSelectedTextHighlightStyles(
                        highlightcolor,
                        !!this.pdfViewer,
                        isLink,
                    ),
                ]

                nextStyles = getBaseTextHighlightStyles(
                    highlightcolor,
                    !!this.pdfViewer,
                )
            } else {
                const existingHighlightColor = highlight.getAttribute(
                    'highlightColor',
                )

                prevStyles = [
                    getSelectedRectHighlightStyles(
                        highlightcolor,
                        !!this.pdfViewer,
                    ),
                ]
                nextStyles = getBaseRectHighlightStyles(
                    highlightcolor,
                    !!this.pdfViewer,
                )
            }

            for (const style of prevStyles) {
                highlightStyles.removeStyles(style)
            }
            highlightStyles.addStyles(nextStyles)
        })
    }

    /**
     * Unwraps the `memex-highlight` element from the highlight,
     * resetting the DOM Text to how it was.
     */
    private _removeHighlight = (highlight: Element) => {
        const parent = highlight.parentNode
        while (highlight.firstChild) {
            parent.insertBefore(highlight.firstChild, highlight)
        }
        parent.removeChild(highlight)
    }

    /**
     * Removes the highlights of a given annotation.
     */
    removeAnnotationHighlight: HighlightRendererInterface['removeAnnotationHighlight'] = ({
        id,
    }) => {
        const highlights = this.document.querySelectorAll(
            `.${DEF_HIGHLIGHT_CSS_CLASS}[data-annotation="${id}"]`,
        )
        highlights.forEach((highlight) => this._removeHighlight(highlight))
    }
}
