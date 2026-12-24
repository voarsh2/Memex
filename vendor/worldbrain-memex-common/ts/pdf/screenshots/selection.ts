import { DEF_HIGHLIGHT_CSS_CLASS } from '../../in-page-ui/highlighting/constants'
import type { PdfScreenshotAnchor } from '../../annotations/types'
import { dataUriToCanvas } from '../../utils/blob-to-data-url'

export interface PdfScreenshot {
    anchor: PdfScreenshotAnchor
    screenshot: HTMLCanvasElement
}

export async function promptPdfScreenshot(
    parentDocument,
    pdfViewer,
    params: {
        captureScreenshot?: () => Promise<string> | undefined
        htmlElToCanvasEl: (el: HTMLElement) => Promise<HTMLCanvasElement>
    },
): Promise<PdfScreenshot> {
    let screenshotDataUri
    let screenshotCanvas
    let isDrawing = true

    const rectangleEl = document.createElement('div')
    rectangleEl.id = 'tmpScreenshotSelectionRectangle'
    rectangleEl.style.position = 'absolute'
    rectangleEl.style.left = '0'
    rectangleEl.style.top = '0'
    rectangleEl.style.width = '50px'
    rectangleEl.style.height = '50px'
    rectangleEl.style.background = `rgba(1.0, 0, 0, 0.05)`
    rectangleEl.style.borderRadius = '6px'
    rectangleEl.style.outlineWidth = `3px`
    rectangleEl.style.outlineColor = `#11C278`
    rectangleEl.style.outlineStyle = `solid`
    rectangleEl.style.visibility = 'hidden'

    const messageEl = parentDocument.createElement('div')
    messageEl.style.position = 'absolute'
    messageEl.style.left = '50%'
    messageEl.style.top = '10%'
    messageEl.style.transform = 'translate(-50%, -50%)'
    messageEl.style.background = '#12131Bc9'
    messageEl.style.borderRadius = '10px'
    messageEl.style.border = '#3E3F47'
    messageEl.style.color = '#FAFAFA'
    messageEl.style.boxShadow =
        '0 0 #0000, 0 0 #0000, 0 4px 6px -1px rgba(0, 0, 0, .1), 0 2px 4px -2px rgba(0, 0, 0, .1'
    messageEl.style.padding = '20px'
    messageEl.style.userSelect = 'none'
    const messageText1 = parentDocument.createElement('div')
    messageText1.innerHTML = '<strong>Draw a rectangle</strong>'
    messageText1.style.textAlign = 'center'
    messageEl.appendChild(messageText1)

    const messageText2 = parentDocument.createElement('div')
    messageText2.innerHTML = 'Press "space" while dragging to reposition'
    messageEl.appendChild(messageText2)

    const overlayEl = parentDocument.createElement('div')
    overlayEl.style.position = 'fixed'
    overlayEl.style.left = '0'
    overlayEl.style.top = '0'
    overlayEl.style.width = '100%'
    overlayEl.style.height = '100%'
    overlayEl.appendChild(rectangleEl)
    overlayEl.appendChild(messageEl)

    const viewerEl = parentDocument.getElementById('viewerContainer')
    viewerEl.appendChild(overlayEl)

    function range(size: number, startAt = 0) {
        return [...Array(size).keys()].map((i) => i + startAt)
    }
    function isPointInClientRect(rect: DOMRect, x: number, y: number): boolean {
        return (
            x >= rect.left &&
            x <= rect.right &&
            y >= rect.top &&
            y <= rect.bottom
        )
    }
    function cropCanvas(
        originalCanvas: HTMLCanvasElement,
        position: Vec2,
        dimensions: Vec2,
    ): HTMLCanvasElement {
        // Create a new canvas element to hold the cropped image
        const croppedCanvas = parentDocument.createElement('canvas')
        const ctx = croppedCanvas.getContext('2d')

        // Set the dimensions of the new canvas to match the cropped area
        croppedCanvas.width = dimensions[0]
        croppedCanvas.height = dimensions[1]

        // Use the drawImage method to copy the cropped region from the original canvas to the new canvas
        if (ctx) {
            ctx.drawImage(
                originalCanvas,
                position[0],
                position[1],
                dimensions[0],
                dimensions[1],
                0,
                0,
                dimensions[0],
                dimensions[1],
            )
        } else {
            throw new Error('Could not get 2D context for canvas.')
        }

        return croppedCanvas
    }

    const pdfApplication = pdfViewer['PDFViewerApplication']
    const activePageNumber = pdfApplication.page as number

    const pageNumbers = [activePageNumber]
    for (const distance of range(10, 1)) {
        pageNumbers.push(activePageNumber + distance)

        const min = activePageNumber - distance
        if (min > 0) {
            pageNumbers.push(min)
        }
    }

    const pageNumber = activePageNumber

    const pageEl = viewerEl.querySelector(
        `.page[data-page-number='${pageNumber}']`,
    ) as HTMLDivElement
    if (!pageEl) {
        return null
    }
    const pageCanvasWrapperEl = pageEl.querySelector(
        `.canvasWrapper`,
    ) as HTMLElement

    type Vec2 = [number, number]
    const translateRect = async (
        absolutePos: Vec2,
        dimensions: Vec2,
        screenshotDataUri: string,
    ): Promise<PdfScreenshot | null> => {
        const boundingRect = pageCanvasWrapperEl.getBoundingClientRect()

        const position: Vec2 = [
            absolutePos[0] - boundingRect.left,
            absolutePos[1] - boundingRect.top,
        ]

        let cropPos: Vec2
        let cropped

        if (
            pdfViewer &&
            !window.location.href.includes('/pdfjs/viewer.html?file')
        ) {
            cropPos = [position[0], position[1]]
            cropped = cropCanvas(screenshotCanvas, cropPos, dimensions)
        } else if (params.captureScreenshot) {
            // screenshotDataUri = await browserAPI.tabs.captureVisibleTab(
            //     undefined,
            //     {
            //         format: 'png',
            //     },
            // )
            screenshotCanvas = await dataUriToCanvas(screenshotDataUri)
            cropPos = [absolutePos[0], absolutePos[1]]
            cropped = cropCanvas(screenshotCanvas, cropPos, dimensions)
        }

        const normalizeFactor = (1 /
            pdfApplication.pdfViewer.currentScale) as number
        const normalizedPosition: Vec2 = [
            position[0] * normalizeFactor,
            position[1] * normalizeFactor,
        ]
        const normalizedDimensions: Vec2 = [
            dimensions[0] * normalizeFactor,
            dimensions[1] * normalizeFactor,
        ]
        const result: PdfScreenshot = {
            anchor: {
                pageNumber,
                position: normalizedPosition,
                dimensions: normalizedDimensions,
            },
            screenshot: cropped,
        }

        // DEBUG: Uncomment to show rectangle that will be used to generate anchor
        // const anchored = document.createElement('div')
        // anchored.style.position = 'absolute'
        // anchored.style.left = `${position[0]}px`
        // anchored.style.top = `${position[1]}px`
        // anchored.style.width = `${dimensions[0]}px`
        // anchored.style.height = `${dimensions[1]}px`
        // anchored.style.background = `rgba(1.0, 0, 0, 0.05)`
        // anchored.style.borderRadius = `10px`
        // anchored.style.borderWidth = `3px`
        // anchored.style.borderColor = `#11C27880` // `#11C27880`
        // anchored.style.borderStyle = `solid`
        // anchored.id = `tmpScreenshotSelectionRectangle`
        // pageCanvasWrapperEl.appendChild(anchored)

        // // DEBUG: Uncomment to show whole captured page directly after taking screenshot
        // ;(globalThis as any).chrome.tabs.create({
        //     url: screenshotCanvas.toDataURL(),
        // })

        // // DEBUG: Uncomment to show image directly after taking it
        // ;(globalThis as any).chrome.tabs.create({
        //     url: cropped.toDataURL(),
        // })

        return result
    }

    function changeOpacityOfExistingHighlights(opacity): Promise<void> {
        return new Promise((resolve) => {
            const pdfApplication = pdfViewer['PDFViewerApplication']

            const activePageNumber = pdfApplication.page as number
            const pageEl = viewerEl.querySelector(
                `.page[data-page-number='${activePageNumber}']`,
            ) as HTMLDivElement
            const pageCanvasWrapperEl = pageEl.querySelector(`.canvasWrapper`)
            const highlightsLayer = pageEl.querySelector(
                `.hypothesis-highlight-layer`,
            ) as HTMLElement
            const highlightElements = pageCanvasWrapperEl.querySelectorAll(
                '.' + DEF_HIGHLIGHT_CSS_CLASS,
            )

            const promises = []

            if (highlightElements && highlightElements.length > 0) {
                highlightElements.forEach((element: Element) => {
                    const htmlElement = element as HTMLElement
                    htmlElement.style.transition = 'opacity 0.05s ease-in-out'
                    htmlElement.style.opacity = opacity

                    const promise = new Promise<void>((resolve) => {
                        htmlElement.addEventListener(
                            'transitionend',
                            () => {
                                resolve()
                            },
                            { once: true },
                        )
                    })
                    promises.push(promise)
                })
            }

            if (highlightsLayer) {
                highlightsLayer.style.transition = 'opacity 0.05s ease-in-out'
                highlightsLayer.style.opacity = opacity

                const promise = new Promise<void>((resolve) => {
                    highlightsLayer.addEventListener(
                        'transitionend',
                        () => {
                            resolve()
                        },
                        { once: true },
                    )
                })
                promises.push(promise)
            }

            Promise.all(promises).then(() => resolve())
        })
    }
    let isSpacePressed = false
    let escapeHasBeenPressed = false
    let spaceBarInitPosition: Vec2 = [0, 0]
    let mousePosition: Vec2 = [0, 0]
    let initPosition: Vec2 = [0, 0]
    let rectPosition: Vec2 = [0, 0]
    let rectDimensions: Vec2 = [0, 0]
    let diffPosition: Vec2 = [0, 0]

    parentDocument.addEventListener('mousemove', (event) => {
        mousePosition = [event.clientX, event.clientY]
    })

    parentDocument.addEventListener('keydown', (event) => {
        if (event.code === 'Space' && isDrawing) {
            if (!isSpacePressed) {
                event.preventDefault()
                isSpacePressed = true
                spaceBarInitPosition = mousePosition
            } else {
                event.preventDefault()
            }
        }
        if (event.code === 'Escape' && isDrawing) {
            // Cancel the rectangle capturing process
            isDrawing = false
            rectangleEl.style.display = 'none'
            escapeHasBeenPressed = true
            messageEl.remove()
            overlayEl.remove()
            changeOpacityOfExistingHighlights(1)
            event.preventDefault()
        }
    })

    parentDocument.addEventListener('keyup', (event) => {
        if (event.code === 'Space') {
            isSpacePressed = false
            initPosition = rectPosition
        }
    })

    const moveHandler = (event: MouseEvent) => {
        if (isSpacePressed) {
            // Calculate the difference between the current mouse position and the initial mouse position
            diffPosition = [
                event.clientX - spaceBarInitPosition[0],
                event.clientY - spaceBarInitPosition[1],
            ]

            // Add the difference to the original rectangle position
            rectPosition = [
                initPosition[0] + diffPosition[0],
                initPosition[1] + diffPosition[1],
            ]
        } else {
            // If space is not pressed, resize the rectangle as before
            const currentPosition = [event.clientX, event.clientY]
            const dimensions: Vec2 = [
                currentPosition[0] - initPosition[0],
                currentPosition[1] - initPosition[1],
            ]
            rectPosition = [
                dimensions[0] >= 0 ? initPosition[0] : currentPosition[0],
                dimensions[1] >= 0 ? initPosition[1] : currentPosition[1],
            ]
            rectDimensions = [Math.abs(dimensions[0]), Math.abs(dimensions[1])]
        }

        rectangleEl.style.left = `${rectPosition[0]}px`
        rectangleEl.style.top = `${rectPosition[1]}px`
        rectangleEl.style.width = `${rectDimensions[0]}px`
        rectangleEl.style.height = `${rectDimensions[1]}px`
    }
    let messageIsCentered = true
    messageEl.addEventListener('mouseenter', () => {
        isDrawing = true
        if (messageIsCentered) {
            messageEl.style.top = '20%'
        } else {
            messageEl.style.top = '50%'
        }
        messageIsCentered = !messageIsCentered
    })
    // DEBUG: Uncomment to directly take screenshot without manual input
    // setTimeout(() => {
    //     // overlayEl.remove()
    //     translateRect([574, 215], [96, 75])
    // }, 500)
    overlayEl.addEventListener('mousedown', async (event) => {
        messageEl.remove()
        overlayEl.style.background = 'none'
        isDrawing = true
        initPosition = [event.clientX, event.clientY]
        overlayEl.addEventListener('mousemove', moveHandler)

        parentDocument.getElementById(
            'tmpScreenshotSelectionRectangle',
        ).style.visibility = 'visible'
        if (
            pdfViewer &&
            !window.location.href.includes('/pdfjs/viewer.html?file')
        ) {
            screenshotCanvas = await params.htmlElToCanvasEl(
                pageCanvasWrapperEl,
            )
            screenshotDataUri = screenshotCanvas.toDataURL()
            screenshotCanvas = await dataUriToCanvas(screenshotDataUri)
        }
    })

    await changeOpacityOfExistingHighlights(0)

    if (pdfViewer && params.captureScreenshot) {
        screenshotDataUri = await params.captureScreenshot()
    }

    return new Promise<PdfScreenshot>((resolve) => {
        overlayEl.addEventListener('mouseup', async () => {
            if (rectDimensions[0] < 10 || rectDimensions[1] < 10) {
                return
            }
            if (!escapeHasBeenPressed) {
                parentDocument.getElementById(
                    'tmpScreenshotSelectionRectangle',
                ).style.visibility = 'hidden'
                // DEBUG: Uncomment to log position to copy into lines above to take screenshot without user input
                // ;(window as any)[
                //     'input'
                // ] = `[${rectPosition[0]}, ${rectPosition[1]}], [${rectDimensions[0]}, ${rectDimensions[1]}]`

                overlayEl.remove()

                while (screenshotDataUri == null) {
                    await new Promise((resolve) => setTimeout(resolve, 50))
                }
                const result = await translateRect(
                    rectPosition,
                    rectDimensions,
                    screenshotDataUri,
                )
                resolve(result)
                changeOpacityOfExistingHighlights(1)
                escapeHasBeenPressed = false
            } else {
                escapeHasBeenPressed = false
                resolve(null)
            }
        })
    })
}
