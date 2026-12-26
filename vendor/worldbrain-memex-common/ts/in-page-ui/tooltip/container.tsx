import React, { RefObject } from 'react'
import { Rnd } from 'react-rnd'
import styled, { css, keyframes } from 'styled-components'
import type { AnnotationFunctions, PseudoSelection } from '../types'
import type { TooltipPosition, TooltipKBShortcuts } from './types'
import { Tooltip } from './tooltip'
import { HIGHLIGHT_COLORS_DEFAULT } from '../../common-ui/components/highlightColorPicker/constants'
import TextField from '../../common-ui/components/text-field'
import { ClickAway } from '../../common-ui/components/click-away-wrapper'
import { TOOLTIP_CONTAINER_ID, TOOLTIP_HOST_ID } from './constants'
import type { HighlightColor } from '../../common-ui/components/highlightColorPicker/types'
import TutorialBox from '../../common-ui/components/tutorial-box'
import MemexEditor, { MemexEditorInstance } from '../../editor'
import { ImageSupportInterface } from '../../image-support/types'
import Icon from '../../common-ui/components/icon'
import { PrimaryAction } from '../../common-ui/components/PrimaryAction'
import { AnalyticsCoreInterface } from '../../analytics/types'
import ListsSegment from '../../common-ui/components/result-item-spaces-segment'
import { DEF_HIGHLIGHT_CSS_CLASS } from '../highlighting/constants'
import { cloneSelectionAsPseudoObject } from '../../annotations/utils'
import { TooltipBox } from '../../common-ui/components/tooltip-box'
import { getKeyName } from '../../utils/os-specific-key-names'
import { sleepPromise } from '../../common-ui/utils/promises'
import { UITaskState } from '../../main-ui/types'
import { PopoutBox } from '../../common-ui/components/popout-box'
import { DEFAULT_HIGHLIGHT_COLOR } from '../../annotations/constants'
import {
    RGBAobjectToString,
    modifyDomHighlightColor,
} from '../../common-ui/components/highlightColorPicker/utils'
import KeyboardShortcuts from '../../common-ui/components/keyboard-shortcuts'
import LoadingBlock from '../../common-ui/components/loading-block'
export interface Props extends AnnotationFunctions {
    getKBShortcuts?: () => Promise<TooltipKBShortcuts>
    onExternalDestroy?: (cb: () => void) => void
    openAnnotationEdit?: (
        cb: (
            annotationId: string,
            selection: PseudoSelection,
            openForSpaces: boolean,
        ) => void,
    ) => void
    onTooltipClose?: () => Promise<void>
    onTooltipHide?: () => Promise<void>
    toggleTooltipState?: (state: boolean) => Promise<void>
    onTooltipInit?: (cb: () => void) => void
    getWindow: () => Window
    hideAddToSpaceBtn?: boolean
    context?: 'reader' | 'extension'
    getHighlightColorsSettings?: () => Promise<HighlightColor[]>
    saveHighlightColorsSettings?: (
        newStateInput: HighlightColor[],
    ) => Promise<[]>
    openPDFinViewer?: (url: string) => Promise<void>
    getRootElement: () => HTMLElement
    currentAnnotation?: any
    setCurrentAnnotation?: (annotation: string) => void
    getAnnotationData?: (annotationId: string) => void
    saveAnnotation?: (
        comment: string,
        colorId?: HighlightColor['id'],
        unifiedId?: string,
        dontUpdateState?: boolean,
    ) => Promise<void>
    deleteAnnotation?: (annotationId: string) => Promise<void>
    renderSpacePicker?: (buttonRef?) => JSX.Element
    imageSupportBG?: ImageSupportInterface
    analyticsBG?: AnalyticsCoreInterface
    currentAnnotationLists?: any[]
    getAnnotationLists?: (annotationId: string) => Promise<any[]>
    toggleSpacePicker?: (stateToSet?) => void
    removeSpaceForAnnotation?: (listId: number) => void
    selectSpaceForAnnotation?: (listId: number) => void
    updateSpacesSearchSuggestions?: (query: string) => void
    spaceSearchResults?: any[]
    addNewSpaceViaWikiLinks?: (listName: string) => void
    isAskAIOpen?: boolean
    getCurrentAnnotationLink?: () => string
    showSpacePicker?: boolean
    promptTemplates?: () => JSX.Element
    aiPrompt?: string
    themeVariant?: 'light' | 'dark'
    renderHighlightColorPicker?: () => JSX.Element
    showColorPicker?: boolean
    openImageInPreview: (imageSource: string) => Promise<void>
}

interface TooltipContainerState {
    position: { x: number; y: number } | null
    keyboardShortcuts?: TooltipKBShortcuts
    showTooltip: boolean
    preventClosing: boolean
    isShiftPressed: boolean
    isMouseOverTooltip: boolean
    tooltipDisappear: boolean
    highlightColorSettings: HighlightColor[]
    AIQueryText: string
    copiedToClipboard?: boolean
    tutorialId: string | null
    tooltipState: 'default' | 'askAIquery' | 'addAnnotation' | 'addSpaces'
    isDeboucingEditor?: boolean
    currentAnnotation?: {
        unifiedId: string
        comment?: string
        color?: HighlightColor['id']
    }
    currentAnnotationId?: string
    confirmDeletion: boolean
    linkCopyState: UITaskState
    renderColorPicker: boolean
}

class TooltipContainer extends React.Component<Props, TooltipContainerState> {
    static defaultProps: Pick<Props, 'getWindow'> = {
        getWindow: () => window,
    }

    private colorPickerCloseTimeout: any | null = null

    MOD_KEY = getKeyName({ key: 'mod' })

    askAIButtonRef = React.createRef<HTMLDivElement>()
    spacesButtonRef = React.createRef<HTMLDivElement>()
    colorPickerButtonRef = React.createRef<HTMLDivElement>()
    highlightButtonRef = React.createRef<HTMLDivElement>()
    containerRef = React.createRef<HTMLDivElement>()
    private editorRef: MemexEditorInstance

    savedSelection = null
    selectionForAI = null

    state: TooltipContainerState = {
        position: null,
        showTooltip: false,
        preventClosing: true,
        isShiftPressed: false,
        isMouseOverTooltip: false,
        tooltipDisappear: false,
        highlightColorSettings: null,
        AIQueryText: '',
        copiedToClipboard: false,
        tutorialId: null,
        tooltipState: 'default',
        isDeboucingEditor: false,
        currentAnnotation: null,
        currentAnnotationId: null,
        confirmDeletion: false,
        linkCopyState: 'pristine',
        renderColorPicker: false,
    }

    async componentDidMount() {
        const isTooltipEnabled = await this.props.tooltip?.getState()
        this.setState({ isShiftPressed: false })
        document.addEventListener('selectionchange', () => {
            if (
                this.props.currentAnnotation == null &&
                !this.state.renderColorPicker
            ) {
                const selection = this.props
                    .getWindow()
                    ?.getSelection()
                    ?.toString()
                if (selection?.trim() !== '') {
                    this.selectionForAI = selection
                } else if (
                    selection?.trim() === '' &&
                    this.state.tooltipState === 'default'
                ) {
                    this.hideTooltip()
                }
            }
        })

        this.props.onExternalDestroy?.(() =>
            this.setState({ showTooltip: false, position: null }),
        )
        if (this.props.shouldInitTooltip) {
            this.props.onTooltipInit?.(async () => {
                const isTooltipEnabled = await this.props.tooltip?.getState()

                return this.showTooltip(
                    !isTooltipEnabled ||
                        this.state.tooltipState === 'addAnnotation',
                    this.state.tooltipState,
                )
            })
        }

        this.props.openAnnotationEdit?.(
            async (
                annotationIdInput: string,
                selection: PseudoSelection,
                openForSpaces: boolean,
            ) => {
                this.makeTooltipDisappear(true)
                let annotationId = annotationIdInput
                let tooltipState:
                    | 'default'
                    | 'askAIquery'
                    | 'addAnnotation'
                    | 'addSpaces' = annotationIdInput
                    ? 'addAnnotation'
                    : openForSpaces
                    ? 'addSpaces'
                    : 'default'

                this.setState({
                    tooltipState: tooltipState,
                })

                await this.showTooltip(
                    !isTooltipEnabled ||
                        this.state.tooltipState === 'addAnnotation',
                    this.state.tooltipState,
                )

                // timeout is here to wait for showing the tooltip until the position is calculated, removing ugly glitches

                // A click on a highlight leaves no selection to position from,
                // and without a position the wait below runs to its end
                const byHighlight =
                    annotationIdInput &&
                    this.state.position == null &&
                    this.positionByHighlight(annotationIdInput)
                if (byHighlight) {
                    this.setState({ position: byHighlight })
                }

                let attempts = 0
                const maxAttempts = 20 // 10 seconds max (20 * 500ms)
                let timeout = 10

                while (
                    !byHighlight &&
                    this.state.position == null &&
                    (this.currentSelection.toString().length === 0 ||
                        selection.toString().length === 0) &&
                    attempts < maxAttempts
                ) {
                    // this.setState({
                    //     position: this.calculateTooltipPostion(selection),
                    // })
                    await new Promise((resolve) => setTimeout(resolve, timeout))

                    attempts++
                    timeout = Math.min(timeout * 1.5, 1000) // Increase timeout, max 1000ms
                }

                if (attempts === maxAttempts) {
                    console.warn(
                        'Failed to calculate tooltip position after 10 seconds',
                    )
                }

                await new Promise((resolve) => setTimeout(resolve, 0))
                this.makeTooltipDisappear(false)

                if (openForSpaces) {
                    //this should make sure that the annotationlists are there before opening the space picker
                    this.props.toggleSpacePicker(true)
                    this.setState({
                        tooltipState: 'addSpaces',
                        showTooltip: true,
                        preventClosing: false,
                    })
                } else {
                    this.setState({
                        tooltipState: 'addAnnotation',
                        showTooltip: true,
                        preventClosing: false,
                    })
                }

                // this.showTooltip()
                // this loop is here to ensure the annotation is created before continuing with showing the tooltip, otherwise the right data may not be there
                if (annotationId == null) {
                    annotationId = await this.props.createHighlight(
                        selection ?? this.currentSelection,
                        openForSpaces ? false : null,
                        false,
                        false,
                        null,
                        false,
                    )
                }

                if (!annotationId) {
                    return
                }

                if (this.props.setCurrentAnnotation) {
                    this.props.setCurrentAnnotation(annotationId)
                }

                this.setState({
                    currentAnnotationId: annotationId,
                })

                let annotationsLists = null
                if (this.props.getAnnotationLists) {
                    annotationsLists = await this.props.getAnnotationLists(
                        annotationId,
                    )
                }

                while (annotationsLists == null) {
                    annotationsLists = await this.props.getAnnotationLists(
                        annotationId,
                    )
                    await new Promise((resolve) => setTimeout(resolve, 100))
                }

                this.setState({
                    currentAnnotationId: annotationId,
                })
                await new Promise((resolve) => setTimeout(resolve, 50))

                this.editorRef?.focus()
                return
            },
        )

        if (this.props.getKBShortcuts) {
            const keyboardShortcuts = await this.props.getKBShortcuts()
            this.setState({ keyboardShortcuts })
        }

        if (
            this.props.context === 'extension' &&
            this.props.getHighlightColorsSettings
        ) {
            const highlightColorSettings = await this.props.getHighlightColorsSettings()

            if (highlightColorSettings == null) {
                this.setState({
                    highlightColorSettings: [...HIGHLIGHT_COLORS_DEFAULT],
                })
            } else {
                this.setState({ highlightColorSettings })
            }
        }

        // await new Promise((resolve) => setTimeout(resolve, 100))
        this.handleKeyDown = this.handleKeyDown.bind(this)
        document.addEventListener('click', this.handleDetectHighlightClick)
        this.handleKeyUp = this.handleKeyUp.bind(this)
        document.addEventListener('keydown', this.handleKeyDown)
        document.addEventListener('keyup', this.handleKeyUp)
    }

    async componentDidUpdate(
        prevProps: Props,
        prevState: TooltipContainerState,
    ) {
        if (
            prevState.currentAnnotation?.unifiedId !==
            this.state.currentAnnotation?.unifiedId
        ) {
            if (prevState.currentAnnotation?.comment != null) {
                await this.props.saveAnnotation(
                    prevState.currentAnnotation?.comment,
                    prevState.currentAnnotation?.color,
                    prevState.currentAnnotation?.unifiedId,
                    true,
                )
            }
        }

        if (prevProps.currentAnnotation !== this.props.currentAnnotation) {
            this.editorRef?.updateContentExternally(
                this.props.currentAnnotation?.comment,
            )

            // if (
            //     prevProps.currentAnnotation?.unifiedId != null &&
            //     prevProps.currentAnnotation?.unifiedId !==
            //         this.props.currentAnnotation?.unifiedId
            // ) {
            //     await this.props.saveAnnotation(
            //         prevProps.currentAnnotation?.comment,
            //         prevProps.currentAnnotation.unifiedId,
            //     )
            // }

            if (
                prevProps.currentAnnotation?.comment == null &&
                this.props.currentAnnotation?.comment != null
            ) {
            }
            this.setState({
                currentAnnotation: this.props.currentAnnotation,
                confirmDeletion: false,
            })
            this.selectionForAI = null
        }
        if (prevProps.aiPrompt !== this.props.aiPrompt) {
            this.setState({
                AIQueryText: this.props.aiPrompt,
            })
        }
        if (prevProps.showColorPicker !== this.props.showColorPicker) {
            this.setState({
                renderColorPicker: this.props.showColorPicker,
            })
            if (
                this.props.showColorPicker != null &&
                !this.props.showColorPicker
            ) {
                this.makeTooltipDisappear(true)
                setTimeout(() => {
                    this.hideTooltip()
                }, 200)
                this.makeTooltipDisappear(false)
            }
        }
    }

    componentWillUnmount() {
        if (this.props.setCurrentAnnotation) {
            this.props.setCurrentAnnotation(null)
        }
        // Remove event listeners
        document.removeEventListener('keydown', this.handleKeyDown)
        document.removeEventListener('keyup', this.handleKeyUp)
        document.removeEventListener('click', this.handleMouseDown)
        document.addEventListener('click', this.handleDetectHighlightClick)
    }

    handleDetectHighlightClick = (event) => {
        if (
            !this.state.isShiftPressed &&
            event.target.classList.contains(DEF_HIGHLIGHT_CSS_CLASS)
        ) {
            const annotationContainerElement = event.target.parentElement
            const allAnnotationElements = []

            Array.from(annotationContainerElement.children).forEach((child) => {
                if (
                    (child as HTMLElement).classList.contains(
                        'selectedAnnotation',
                    )
                ) {
                    allAnnotationElements.push(child)
                }
            })

            let maxRight = 0,
                maxBottom = 0,
                minLeft = Infinity
            for (const element of allAnnotationElements) {
                const rect = element.getBoundingClientRect()
                if (rect.right > maxRight) maxRight = rect.right
                if (rect.bottom > maxBottom) maxBottom = rect.bottom
                if (rect.left < minLeft) minLeft = rect.left
            }

            const windowWidth = this.props.getWindow().innerWidth
            const windowHeight = this.props.getWindow().innerHeight
            const scrollX = this.props.getWindow().scrollX
            const scrollY = this.props.getWindow().scrollY
            const offset = 50 // Minimum offset from screen edges

            const elementWidth = this.props.context === 'reader' ? 105 : 250
            const elementHeight =
                this.state.tooltipState === 'addAnnotation' ? 300 : 40

            // Calculate initial x position
            let x = Math.max((minLeft + maxRight) / 2, 20) - elementWidth / 2

            // Adjust x to stay within boundaries
            x = Math.max(
                offset,
                Math.min(x, windowWidth - elementWidth - offset),
            )

            // Calculate initial y position
            let y = maxBottom + 10

            // Adjust y to stay within boundaries
            if (y + elementHeight > windowHeight - offset) {
                // If tooltip would exceed bottom boundary, place it above the selection
                y = Math.max(offset, minLeft - elementHeight - 10)
            }

            const position = {
                x: x + scrollX,
                y: y + scrollY,
            }

            return position
        }
    }

    async handleKeyDown(event) {
        let shouldTriggerKeyDown = false

        if (this.state.showTooltip) {
            shouldTriggerKeyDown = true
        }

        if (this.currentSelection.toString().length > 0) {
            shouldTriggerKeyDown = true
        }

        if (shouldTriggerKeyDown) {
            if (
                event.key !== 'Enter' &&
                event.key !== 'Escape' &&
                event.key !== 'Backspace'
            ) {
                event.stopPropagation()
            }

            if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                event.stopPropagation()
                await this.props.saveAnnotation(
                    this.state.currentAnnotation?.comment,
                )
                this.hideTooltip()
            }
            if (event.target.contentEditable === 'true') {
                return
            }
            this.updateSavedSelection()

            if (event.key === 'Shift') {
                event.stopPropagation()
                this.setState({ isShiftPressed: true })
            }

            if (
                event.key === 'Shift' &&
                !this.state.isMouseOverTooltip &&
                this.savedSelection?.toString()?.length > 0 &&
                !this.state.renderColorPicker
            ) {
                event.stopPropagation()
                // this.hideTooltip()
                const selection = this.props.getWindow()?.getSelection()
                this.setState({ isShiftPressed: true, showTooltip: false })
                selection.addRange(
                    this.savedSelection.getRangeAt(0).cloneRange(),
                )
                selection.addRange(
                    this.savedSelection.getRangeAt(0).cloneRange(),
                )
            }

            const keyToNumber = parseFloat(event.key)

            if (
                !isNaN(keyToNumber) &&
                keyToNumber >= 0 &&
                keyToNumber <= 9 &&
                this.state.highlightColorSettings &&
                (this.savedSelection.toString().length > 0 ||
                    this.props.currentAnnotation != null)
            ) {
                event.stopPropagation()

                if (this.props.currentAnnotation != null) {
                    const colorToSave = this.state.highlightColorSettings[
                        keyToNumber - 1
                    ]

                    this.props.saveAnnotation(
                        this.state.currentAnnotation.comment,
                        colorToSave.id,
                    )

                    let highlights: NodeListOf<Element> = document.querySelectorAll(
                        '.' + DEF_HIGHLIGHT_CSS_CLASS,
                    )

                    let filteredHighlights = Array.from(highlights).filter(
                        (highlight) => {
                            return highlight.classList.contains(
                                `memex-highlight-${this.props.currentAnnotation.unifiedId}`,
                            )
                        },
                    )

                    for (let element of filteredHighlights) {
                        modifyDomHighlightColor(element, colorToSave)
                    }
                } else {
                    this.createHighlight(
                        false,
                        this.state.highlightColorSettings[keyToNumber - 1]?.id,
                        event,
                    )
                }
            }

            if (event.key === 'Escape') {
                this.hideTooltip()
            }
        }
    }

    handleKeyUp(event) {
        if (event.target.contentEditable === 'true') {
            return
        }

        if (event.key === 'Shift') {
            this.setState({ isShiftPressed: false })
        }

        const isTextField = (element) => {
            return (
                (element.tagName === 'INPUT' && element.type === 'text') ||
                element.tagName === 'TEXTAREA'
            )
        }

        if (isTextField(event.target)) {
            return
        }
        if (this.savedSelection) {
        }

        if (
            event.key === 'Shift' &&
            this.props.getWindow().getSelection().toString().length > 0
        ) {
            this.setState({ isShiftPressed: false, showTooltip: true })
        }
        if (
            event.key === 'Shift' &&
            this.props.getWindow().getSelection().toString().length === 0 &&
            this.state.tooltipState !== 'addAnnotation' &&
            !this.state.renderColorPicker
        ) {
            if (!this.state.preventClosing) {
                this.setState({ isShiftPressed: false, showTooltip: false })
            }
        }
    }

    handleMouseDown(event) {
        if (!!this.state?.isShiftPressed) {
            this.updateSavedSelection()
        }
    }

    updateSavedSelection() {
        if (this.props.getWindow()?.getSelection()?.rangeCount > 0) {
            this.savedSelection = this.currentSelection
        }
    }

    private get currentSelection(): PseudoSelection {
        return cloneSelectionAsPseudoObject(
            this.props.getWindow().getSelection(),
        )
    }

    private calculateTooltipPostion(
        selectionInput?: PseudoSelection,
    ): TooltipPosition | null {
        try {
            const selection = selectionInput ?? this.currentSelection
            const range = selection.getRangeAt(0)
            const boundingRect = range.getBoundingClientRect()
            const elementWidth = this.props.context === 'reader' ? 105 : 250
            const elementHeight =
                this.state.tooltipState === 'addAnnotation' ? 300 : 40 // Estimate of tooltip height, adjust as needed
            const windowWidth = this.props.getWindow().innerWidth
            const windowHeight = this.props.getWindow().innerHeight
            const scrollY = this.props.getWindow().scrollY
            const offset = 50 // Minimum offset from screen edges

            // Calculate initial x position
            let x =
                (boundingRect.left + boundingRect.right) / 2 - elementWidth / 2

            // Adjust x to stay within boundaries
            x = Math.max(
                offset,
                Math.min(x, windowWidth - elementWidth - offset),
            )

            // Calculate initial y position
            let y = scrollY + boundingRect.bottom + 10

            // Adjust y to stay within boundaries
            if (y + elementHeight > windowHeight - offset) {
                // If tooltip would exceed bottom boundary, place it above the selection
                y = Math.max(
                    offset,
                    scrollY + boundingRect.top - elementHeight - 10,
                )
            }

            return { x, y }
        } catch (err) {
            return null
        }
    }

    /** Just under the highlight of a saved annotation */
    private positionByHighlight(annotationId: string) {
        const highlights = document.querySelectorAll(
            `.${DEF_HIGHLIGHT_CSS_CLASS}[data-annotation="${annotationId}"]`,
        )
        const rect = highlights[highlights.length - 1]?.getBoundingClientRect()
        if (!rect) {
            return null
        }
        const view = this.props.getWindow()
        return {
            x: view.scrollX + Math.max(20, rect.left),
            y: view.scrollY + rect.bottom + 10,
        }
    }

    private showTooltip = async (
        forceOpen?: boolean,
        startState:
            | 'default'
            | 'askAIquery'
            | 'addAnnotation'
            | 'addSpaces' = 'default',
    ) => {
        const isTooltipEnabled = await this.props.tooltip?.getState()
        if (
            this.currentSelection.focusNode?.parentElement.contentEditable ===
            'true'
        ) {
            return
        }

        if (this.currentSelection.toString().length === 0 && !forceOpen) {
            this.setState({
                showTooltip: true,
            })
            this.makeTooltipDisappear(true)
            return true
        }

        if (this.selectionForAI == null) {
            const selection = this.props.getWindow().getSelection()?.toString()
            if (selection?.trim() !== '') {
                this.selectionForAI = selection
            }
        }

        this.makeTooltipDisappear(false)

        if (
            isTooltipEnabled != null &&
            !isTooltipEnabled &&
            startState === 'default'
        ) {
            return
        }

        this.setState({
            // Nothing selected leaves it where it is
            position: this.calculateTooltipPostion() ?? this.state.position,
        })

        document.addEventListener('click', this.handleMouseDown)
        if (!!this.state.isShiftPressed) {
            return
        } // Do nothing if Shift is pressed

        // prevent skipping around of the position of the tooltip
        setTimeout(() => {
            this.makeTooltipDisappear(false)
            this.setState({
                preventClosing: true,
            })

            this.setState({
                showTooltip: true,
                preventClosing: true,
            })
        }, 50)
        setTimeout(() => {
            this.setState({
                preventClosing: false,
            })
        }, 400)
        return true
    }

    private closeTooltip: React.MouseEventHandler = async (event) => {
        event.preventDefault()
        event.stopPropagation()
        if (event.shiftKey) {
            await this.props.toggleTooltipState?.(false)
        }
        await this.props.onTooltipClose?.()
        document.removeEventListener('click', this.handleMouseDown)
        this.setState({ showTooltip: false })
        this.setState({
            isMouseOverTooltip: false,
        })
    }

    private hideTooltip = async () => {
        this.makeTooltipDisappear(true)
        await this.saveAnnotationEditState()
        this.setState({
            tooltipState: 'default',
            currentAnnotation: null,
            currentAnnotationId: null,
        })
        if (this.props.setCurrentAnnotation && this.props.currentAnnotation) {
            this.props.setCurrentAnnotation(null)
        }
        if (this.props.toggleSpacePicker) {
            this.props.toggleSpacePicker(false)
        }
        this.setState({ showTooltip: false, tooltipState: 'default' })
        await this.props.onTooltipHide?.()
    }

    private makeTooltipDisappear = (shouldDisappear) => {
        this.setState({
            tooltipDisappear: shouldDisappear,
        })
    }

    private createHighlight = async (
        drawRectangle: boolean,
        colorId?: HighlightColor['id'],
        event?: React.MouseEvent | React.KeyboardEvent,
    ) => {
        try {
            this.makeTooltipDisappear(true)
            this.setState({
                renderColorPicker: false,
            })
            await this.props.createHighlight(
                this.currentSelection,
                event.shiftKey ? true : null,
                drawRectangle,
                null,
                colorId,
                false,
            )
        } catch (err) {
            throw err
        } finally {
            this.setState({
                renderColorPicker: false,
            })
            await this.hideTooltip()
            this.makeTooltipDisappear(false)
        }
    }

    private createAnnotation: React.MouseEventHandler = async (e) => {
        e.preventDefault()
        e.stopPropagation()

        try {
            this.makeTooltipDisappear(true)
            await this.props.createAnnotation(
                this.currentSelection,
                e.shiftKey ? true : null,
                false,
                false,
                null,
            )
        } catch (err) {
            throw err
        } finally {
            await this.hideTooltip()
            this.makeTooltipDisappear(false)
        }
    }

    private createLink: React.MouseEventHandler = async (e) => {
        this.setState({
            linkCopyState: 'running',
        })
        if (this.props.currentAnnotation == null) {
            try {
                this.setState({
                    copiedToClipboard: true,
                })
                this.makeTooltipDisappear(true)
                await this.props.createHighlight(
                    this.currentSelection,
                    false,
                    true,
                    true,
                    undefined,
                    true,
                )
            } catch (err) {
                throw err
            } finally {
                await new Promise((resolve) => setTimeout(resolve, 3000))
                this.setState({
                    copiedToClipboard: false,
                })
                await this.hideTooltip()
                this.makeTooltipDisappear(false)
            }
        } else {
            const annotationRemoteId = this.props.currentAnnotation.remoteId

            const baseUrl =
                process.env.NODE_ENV === 'production'
                    ? 'https://memex.social'
                    : 'https://staging.memex.social'

            const url = `${baseUrl}/a/${annotationRemoteId}`

            // Function to copy text to clipboard
            const copyToClipboard = (text) => {
                if (
                    navigator.clipboard &&
                    this.props.getWindow().isSecureContext
                ) {
                    // navigator.clipboard API method
                    return navigator.clipboard
                        .writeText(text)
                        .then(() => {
                            console.log(
                                'Text copied to clipboard successfully.',
                            )
                        })
                        .catch((err) => {
                            console.error(
                                'Failed to copy text to clipboard: ',
                                err,
                            )
                        })
                }
            }

            // Call the function to copy the URL to clipboard
            copyToClipboard(url)
            this.setState({
                linkCopyState: 'success',
            })

            await sleepPromise(3000)
            this.setState({
                linkCopyState: 'pristine',
            })
        }
    }

    private renderAITextField = () => {
        return (
            <AIBoxContainer
                onMouseEnter={() =>
                    this.setState({
                        isMouseOverTooltip: true,
                    })
                }
                onMouseLeave={() =>
                    this.setState({
                        isMouseOverTooltip: false,
                    })
                }
            >
                {this.selectionForAI != null &&
                    this.props.currentAnnotation == null && (
                        <SelectedTextBox>
                            <HighlightBar />
                            <SelectedText>{this.selectionForAI}</SelectedText>
                        </SelectedTextBox>
                    )}
                <TextField
                    placeholder="Enter your question here"
                    value={this.state.AIQueryText}
                    onChange={(e) => {
                        e.preventDefault()
                        e.stopPropagation()
                        this.setState({
                            AIQueryText: (e.target as HTMLInputElement).value,
                        })
                    }}
                    autoFocus={true}
                    width={'100%'}
                    onClick={() => {
                        this.setState({
                            preventClosing: true,
                        })
                    }}
                    onKeyDown={(e) => {
                        e.stopPropagation()

                        this.setState({
                            preventClosing: true,
                        })
                        if (e.key === 'Enter') {
                            this.openAIInterface(e, this.state.AIQueryText)
                        }
                    }}
                    onKeyUp={(e) => {
                        this.setState({
                            preventClosing: true,
                        })
                    }}
                />
                {this.props.promptTemplates()}
            </AIBoxContainer>
        )
    }

    renderTutorialBox() {
        if (this.state.tutorialId != null) {
            return (
                <TutorialBox
                    tutorialId={this.state.tutorialId}
                    onTutorialClose={() => this.setState({ tutorialId: null })}
                    getRootElement={() => this.props.getRootElement()}
                    isHeadless={true}
                />
            )
        }
    }

    convertHTMlTemplateToMarkdown(htmlTemplate) {
        const markdownTemplate = htmlTemplate
            .replace(/<br\s*\/?>/g, '\n')
            .replace(/<[^>]+>/g, '')
        return markdownTemplate
    }

    private openAIInterface = async (event, prompt?: string) => {
        const textToAnalyse = this.convertHTMlTemplateToMarkdown(
            this.props.currentAnnotation?.body ?? this.selectionForAI,
        )
        this.selectionForAI = null
        await Promise.all([
            this.setState({ showTooltip: false, position: null }),
            this.props.askAI(
                textToAnalyse,
                prompt ?? '',
                (event.shiftKey || this.state.tooltipState === 'askAIquery') &&
                    !this.props.isAskAIOpen,
            ),
        ])
        this.setState({
            isMouseOverTooltip: false,
            tooltipState: 'default',
        })
        if (this.props.setCurrentAnnotation) {
            this.props.setCurrentAnnotation(null)
        }
    }

    setDebouncingSaveBlock = (isDeboucingEditor: boolean) => {
        this.setState({ isDeboucingEditor })
    }

    private openSpacePicker: React.MouseEventHandler = async (e) => {
        this.props.toggleSpacePicker(true)
        this.setState({
            tooltipState: 'addSpaces',
        })
        const highlightId = await this.props.createHighlight(
            this.currentSelection,
            false,
            false,
            false,
            null,
            false,
        )
        if (this.props.setCurrentAnnotation) {
            this.props.setCurrentAnnotation(highlightId)
        }
        this.setState({
            currentAnnotationId: highlightId,
        })
    }

    setAnnotationEdit: React.MouseEventHandler = async (e) => {
        this.setState({ tooltipState: 'addAnnotation' })
        const highlightId = await this.props.createHighlight(
            this.currentSelection,
            e.shiftKey ? true : null,
            false,
            false,
            null,
            false,
        )
        if (this.props.setCurrentAnnotation) {
            this.props.setCurrentAnnotation(highlightId)
        }
        this.setState({
            currentAnnotationId: highlightId,
        })

        this.editorRef?.focus()
    }

    saveAnnotationEditState = async () => {
        this.setState({
            preventClosing: false,
        })
        if (
            this.state.currentAnnotation != null &&
            this.state.currentAnnotation?.comment?.length > 0
        ) {
            while (this.state.isDeboucingEditor) {
                await new Promise((resolve) => setTimeout(resolve, 10))
            }
            await this.props.saveAnnotation(
                this.state.currentAnnotation?.comment,
            )
            return
        } else {
            return
        }
    }

    renderAIArea = () => {
        if (this.state.tooltipState === 'askAIquery') {
            return this.renderAITextField()
        }
    }

    renderAnnotationEditArea = () => {
        if (this.state.tooltipState === 'addAnnotation') {
            return (
                <TooltipAnnotionBox
                    onMouseEnter={() =>
                        this.setState({
                            isMouseOverTooltip: true,
                        })
                    }
                    onMouseLeave={() =>
                        this.setState({
                            isMouseOverTooltip: false,
                        })
                    }
                >
                    {' '}
                    {this.state.currentAnnotationId == null ? (
                        <LoadingBlock
                            size={20}
                            height={'150px'}
                            width={'100%'}
                        />
                    ) : (
                        <TooltipAnnotionContainer>
                            <MemexEditor
                                onContentUpdate={(content) => {
                                    this.setState({
                                        preventClosing: true,
                                    })
                                    this.onCommentChange(content)
                                }}
                                markdownContent={
                                    this.state.currentAnnotation?.comment ?? ''
                                }
                                promptPlaceholder={`Write your note. Use #hashtags or [[WikiLinks]] to add Spaces. ( ? ) for formatting help.`}
                                setEditorInstanceRef={(ref) =>
                                    (this.editorRef = ref)
                                }
                                imageSupport={this.props.imageSupportBG}
                                getRootElement={this.props.getRootElement}
                                onKeyDown={this.handleKeyDown}
                                editable={true}
                                setDebouncingSaveBlock={
                                    this.setDebouncingSaveBlock
                                }
                                height="fill-available"
                                updateSpacesSearchSuggestions={
                                    this.props.updateSpacesSearchSuggestions
                                }
                                openImageInPreview={
                                    this.props.openImageInPreview
                                }
                                spaceSearchSuggestions={
                                    this.props.spaceSearchResults
                                }
                                selectSpace={
                                    this.props.selectSpaceForAnnotation
                                }
                                autoFocus
                                addNewSpaceViaWikiLinks={
                                    this.props.addNewSpaceViaWikiLinks
                                }
                            />
                            {this.props.currentAnnotationLists?.length > 0 && (
                                <ListsContainer>
                                    <ListsSegment
                                        lists={
                                            this.props.currentAnnotationLists
                                        }
                                        onEditBtnClick={
                                            this.props.toggleSpacePicker
                                        }
                                        removeSpaceForAnnotation={
                                            this.props.removeSpaceForAnnotation
                                        }
                                    />
                                </ListsContainer>
                            )}
                            <ActionBox>
                                <LeftSideBox>
                                    <PrimaryAction
                                        onClick={async () => {
                                            // this loop is here to make sure the tooltip does not closer earlier than the saving process is done
                                            await this.saveAnnotationEditState()
                                            this.hideTooltip()
                                        }}
                                        label="Save"
                                        size="small"
                                        type="primary"
                                        icon="check"
                                    />
                                </LeftSideBox>
                                <RightSideBox>
                                    {this.renderDeleteButton(null)}
                                    <DragHandle className="dragHandle">
                                        <TooltipBox
                                            tooltipText={'Drag around this box'}
                                            placement="bottom"
                                            getPortalRoot={
                                                this.props.getRootElement
                                            }
                                        >
                                            <Icon
                                                icon="move"
                                                background={'black0'}
                                                height="20px"
                                            />
                                        </TooltipBox>
                                    </DragHandle>
                                </RightSideBox>
                            </ActionBox>
                        </TooltipAnnotionContainer>
                    )}
                </TooltipAnnotionBox>
            )
        }
    }

    renderSpacesButton = (size: 'small') => {
        return (
            <>
                {this.props.renderSpacePicker &&
                    this.props.showSpacePicker &&
                    this.props.renderSpacePicker(this.spacesButtonRef)}

                {this.props.renderSpacePicker && (
                    <PrimaryAction
                        label={size === 'small' ? '' : 'Spaces'}
                        onClick={() => this.props.toggleSpacePicker()}
                        innerRef={this.spacesButtonRef}
                        icon="plus"
                        size={'small'}
                        padding={size === 'small' ? '0px' : '3px 8px'}
                        iconSize="20px"
                        iconColor={
                            this.props.themeVariant === 'dark'
                                ? 'greyScale7'
                                : 'greyScale5'
                        }
                        type={'menuBar'}
                        fullWidth
                    />
                )}
            </>
        )
    }

    renderDeleteButton = (size: 'small' | null) => {
        if (this.props.currentAnnotation != null) {
            return (
                <TooltipBox
                    placement={
                        this.state.tooltipState === 'addSpaces' ||
                        this.state.tooltipState === 'addAnnotation' ||
                        this.state.tooltipState === 'askAIquery'
                            ? 'top'
                            : 'bottom'
                    }
                    tooltipText={
                        <span>
                            You can also press
                            <strong> {this.MOD_KEY} + Z </strong>
                            <br /> to undo the last annotation
                        </span>
                    }
                    getPortalRoot={this.props.getRootElement}
                    fullWidthTarget
                >
                    <PrimaryAction
                        icon="trash"
                        label={
                            size === 'small'
                                ? ''
                                : this.state.confirmDeletion
                                ? 'Confirm'
                                : 'Delete'
                        }
                        onClick={async () => {
                            if (this.state.confirmDeletion) {
                                await this.props.deleteAnnotation(
                                    this.state.currentAnnotationId,
                                )
                                this.setState({
                                    confirmDeletion: false,
                                })
                                this.hideTooltip()
                            } else {
                                this.setState({
                                    confirmDeletion: true,
                                })
                            }
                            // this loop is here to make sure the tooltip does not closer earlier than the saving process is done
                        }}
                        type={'menuBar'}
                        size={'small'}
                        padding={size === 'small' ? '0px' : '3px 8px'}
                        iconSize="20px"
                        iconColor={
                            this.props.themeVariant === 'dark'
                                ? 'greyScale7'
                                : 'greyScale5'
                        }
                        width={'90px'}
                    />
                </TooltipBox>
            )
        }
    }

    renderColorPickerButton = () => {
        if (this.props.currentAnnotation != null) {
            const highlightColorSettings = this.state.highlightColorSettings
            const highlightColor = highlightColorSettings?.find((color) => {
                if (this.props.currentAnnotation.color === color?.id) {
                    return color
                } else {
                    return null
                }
            })

            return (
                <TooltipBox
                    placement={
                        this.state.tooltipState === 'addSpaces' ||
                        this.state.tooltipState === 'addAnnotation' ||
                        this.state.tooltipState === 'askAIquery'
                            ? 'top'
                            : 'bottom'
                    }
                    tooltipText={<span>Change Highlight Color</span>}
                    getPortalRoot={this.props.getRootElement}
                    fullWidthTarget
                >
                    <PrimaryAction
                        icon={
                            <ColorIndicator
                                color={
                                    highlightColor?.color &&
                                    RGBAobjectToString(highlightColor?.color)
                                }
                            />
                        }
                        innerRef={this.colorPickerButtonRef}
                        label={highlightColor?.label ?? 'Color'}
                        onMouseDown={async () => {
                            this.setState({
                                renderColorPicker: !this.state
                                    .renderColorPicker,
                            })
                        }}
                        type={'menuBar'}
                        size={'small'}
                        padding={'3px 8px'}
                        fullWidth
                    />
                </TooltipBox>
            )
        }
    }

    renderColorPicker = (
        ref: RefObject<HTMLDivElement>,
        keyboardShortcuts: TooltipKBShortcuts,
    ) => {
        let mouseEnterTime: number
        if (
            this.state.renderColorPicker &&
            this.props.renderHighlightColorPicker != null
        ) {
            return (
                <PopoutBox
                    getPortalRoot={this.props.getRootElement}
                    placement="bottom-start"
                    targetElementRef={ref.current}
                    offsetX={5}
                    offsetY={-5}
                    closeComponent={() => {
                        this.setState({
                            renderColorPicker: false,
                        })
                    }}
                    instaClose={!this.state.renderColorPicker}
                    onMouseEnter={() => {
                        if (this.colorPickerCloseTimeout) {
                            clearTimeout(this.colorPickerCloseTimeout)
                            this.colorPickerCloseTimeout = null
                        }
                    }}
                    onMouseLeave={() => {
                        this.setRenderColorPicker(false)
                    }}
                    blockedBackgroundTransparent
                >
                    {this.state.tooltipState !== 'addAnnotation' && (
                        <TopSection>
                            <strong>Highlight</strong>
                            {this.props.context === 'extension' && (
                                <KeyboardShortcuts
                                    size={'small'}
                                    keys={keyboardShortcuts?.createHighlight}
                                    getRootElement={this.props.getRootElement}
                                />
                            )}
                        </TopSection>
                    )}
                    {this.props.renderHighlightColorPicker()}
                </PopoutBox>
            )
        }
    }

    onCommentChange = (comment: string) => {
        const currentAnnotation = this.state.currentAnnotation
        currentAnnotation.comment = comment
        this.setState({ currentAnnotation: currentAnnotation })
    }

    setRenderColorPicker = (isShown: boolean) => {
        if (!isShown) {
            this.colorPickerCloseTimeout = setTimeout(() => {
                this.setState({ renderColorPicker: false })
            }, 200) // 200ms delay before closing
        } else {
            if (this.colorPickerCloseTimeout) {
                clearTimeout(this.colorPickerCloseTimeout)
                this.colorPickerCloseTimeout = null
            }
            this.setState({ renderColorPicker: true })
        }
    }

    render() {
        const { showTooltip, position, keyboardShortcuts } = this.state
        return (
            <ContainerBox
                style={
                    position != null
                        ? {
                              top: position.y,
                              left: position.x + 30,
                          }
                        : {}
                }
                id={TOOLTIP_HOST_ID}
                screenPosition="absolute"
                showTooltip={!this.state.tooltipDisappear}
            >
                {this.state.showTooltip && (
                    <ClickAway
                        onClickAway={async () => {
                            await this.saveAnnotationEditState()
                            if (this.props.setCurrentAnnotation) {
                                this.props.setCurrentAnnotation(null)
                            }
                            if (
                                !this.state.preventClosing &&
                                this.state.showTooltip
                            ) {
                                this.hideTooltip()
                            }
                        }}
                        getDocument={() => this.props.getWindow().document}
                        clickThrough={this.state.tooltipState === 'default'}
                        instaClose={this.state.tooltipState !== 'default'}
                    >
                        <Container
                            id={TOOLTIP_CONTAINER_ID}
                            onDragStart={(e) => {
                                e.stopPropagation()
                                e.preventDefault()
                            }}
                            // default={{
                            //     height: 'fit-content',
                            // }}
                            onDragEnd={(e, d) => {
                                this.setState({
                                    position: { x: e.x, y: e.y },
                                })
                            }}
                            minHeight={
                                this.state.tooltipState === 'addAnnotation' &&
                                270
                            }
                            enableResizing={
                                this.state.tooltipState === 'addAnnotation'
                            }
                            dragHandleClassName="dragHandle"
                            // cancel=".noDrag"
                        >
                            <ToolTipActionBar
                                bottomShown={
                                    this.state.tooltipState !== 'default'
                                }
                                id={'tooltipActionBar'}
                                onMouseEnter={() =>
                                    this.setState({
                                        isMouseOverTooltip: true,
                                    })
                                }
                                onMouseLeave={() =>
                                    this.setState({
                                        isMouseOverTooltip: false,
                                    })
                                }
                            >
                                <Tooltip
                                    size={
                                        this.state.tooltipState ===
                                            'askAIquery' ||
                                        this.state.tooltipState ===
                                            'addAnnotation'
                                            ? 'large'
                                            : 'small'
                                    }
                                    keyboardShortcuts={keyboardShortcuts}
                                    createAnnotation={(event) => {
                                        if (this.props.saveAnnotation) {
                                            this.setAnnotationEdit(event)
                                        } else {
                                            this.createAnnotation(event)
                                        }
                                    }}
                                    createHighlight={this.createHighlight}
                                    hideTooltip={this.hideTooltip}
                                    openAIInterface={this.openAIInterface}
                                    closeTooltip={this.closeTooltip}
                                    addToSpace={this.openSpacePicker}
                                    createLink={
                                        this.props.hideAddToSpaceBtn
                                            ? undefined
                                            : this.createLink
                                    }
                                    linkCopyState={this.state.linkCopyState}
                                    copiedToClipBoard={
                                        this.state.copiedToClipboard
                                    }
                                    context={this.props.context}
                                    windowObject={this.props.getWindow()}
                                    highlightColorsSettings={
                                        this.state.highlightColorSettings
                                    }
                                    askAIButtonRef={this.askAIButtonRef}
                                    openPDFinViewer={this.props.openPDFinViewer}
                                    getRootElement={this.props.getRootElement}
                                    setTutorialId={(tutorialId) => {
                                        this.setState({ tutorialId })
                                    }}
                                    renderAIArea={this.renderAIArea}
                                    renderAnnotationEditArea={
                                        this.renderAnnotationEditArea
                                    }
                                    renderColorPickerButton={
                                        this.renderColorPickerButton
                                    }
                                    renderColorPicker={() =>
                                        this.renderColorPicker(
                                            this.highlightButtonRef,
                                            keyboardShortcuts,
                                        )
                                    }
                                    highlightButtonRef={this.highlightButtonRef}
                                    setRenderColorPicker={
                                        this.setRenderColorPicker
                                    }
                                    renderSpacesButton={this.renderSpacesButton}
                                    shouldShowTooltipsAbove={
                                        this.state.tooltipState ===
                                            'addSpaces' ||
                                        this.state.tooltipState ===
                                            'addAnnotation' ||
                                        this.state.tooltipState === 'askAIquery'
                                    }
                                    tooltipState={this.state.tooltipState}
                                />
                            </ToolTipActionBar>

                            {this.state.tooltipState === 'addSpaces' &&
                                this.props.renderSpacePicker &&
                                this.props.showSpacePicker &&
                                this.props.renderSpacePicker()}
                        </Container>
                    </ClickAway>
                )}
                {this.renderTutorialBox()}

                {this.colorPickerButtonRef &&
                (this.state.tooltipState === 'askAIquery' ||
                    this.state.tooltipState === 'addAnnotation')
                    ? this.renderColorPicker(
                          this.colorPickerButtonRef,
                          keyboardShortcuts,
                      )
                    : null}
            </ContainerBox>
        )
    }
}

export default TooltipContainer

const RightSideBox = styled.div`
    display: flex;
    justify-content: flex-end;
    align-items: center;
    grid-gap: 10px;
`
const LeftSideBox = styled.div`
    display: flex;
    justify-content: flex-end;
    align-items: center;
    grid-gap: 10px;
`

const DragHandle = styled.div`
    z-index: 10;
`

const AIBoxContainer = styled.div`
    display: flex;
    justify-content: flex-start;
    align-items: flex-start;
    grid-gap: 10px;
    flex-direction: column;
    padding: 10px;
    position: relative;
    width: 100%;
`

const ActionBox = styled.div`
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding-top: 10px;
    width: fill-available;
    width: 100%;
`

const SelectedTextBox = styled.div`
    display: flex;
    grid-gap: 10x;
    display: flex;
    align-items: center;
    padding: 15px 15px 15px 15px;
    position: relative;
    height: fit-content;
`

const SelectedText = styled.div`
    font-size: 14px;
    font-weight: 400;
    line-height: 1.5;
    letter-spacing: 0.2px;
    color: ${(props) => props.theme.colors.greyScale7};
    padding-left: 20px;
`

const HighlightBar = styled.div<{ color?: string }>`
    background-color: ${(props) => props.color ?? props.theme.colors.prime1};
    margin-right: 10px;
    border-radius: 2px;
    width: 4px;
    top: 0px;
    height: calc(100% - 30px);
    position: absolute;
    margin: 15px 0px 15px 0;
    align-self: center;
    max-height: 100%;
`

const openAnimation = keyframes`
 0% { zoom: 0.8; opacity: 0 }
 80% { zoom: 1.05; opacity: 0.8 }
 100% { zoom: 1; opacity: 1 }`

const Container = styled(Rnd)`
    z-index: 100000;
    border: 1px solid ${(props) => props.theme.colors.greyScale3};
    animation-duration: 0.1s;
    animation: ${openAnimation} cubic-bezier(0.4, 0, 0.16, 0.87);
    background: ${(props) => props.theme.colors.greyScale1};
    box-shadow: 0px 22px 26px 18px rgba(0, 0, 0, 0.03);
    border-radius: 8px;
    height: fit-content;
    min-width: fit-content;
`

const fadeIn = keyframes`
  from {
    opacity: 0;
    transform: scale(0.95);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
`

const fadeOut = keyframes`
  from {
    opacity: 1;
    transform: scale(1);
  }
  to {
    opacity: 0;
    transform: scale(0.95);
  }
`

const ContainerBox = styled.div<{
    screenPosition: string
    showTooltip: boolean
}>`
    position: ${(props) => props.screenPosition};
    width: fit-content;
    height: fit-content;
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 2147483647;
    pointer-events: ${(props) => (props.showTooltip ? 'auto' : 'none')};

    ${(props) =>
        props.showTooltip
            ? css`
                  animation: ${fadeIn} 0.15s ease-out forwards;
              `
            : css`
                  /* animation: ${fadeOut} 0.2s ease-in forwards; */
              `}
`

const ToolTipContainer = styled.div`
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-start;
`

const ToolTipActionBar = styled.div<{
    bottomShown: boolean
}>`
    height: 100%;
    /* ${(props) =>
        props.bottomShown &&
        css`
            border-bottom: 1px solid ${(props) => props.theme.colors.greyScale2};
        `}; */
`

const TooltipAnnotionBox = styled.div`
    display: flex;
    min-width: 400px;
    box-sizing: border-box;
    min-height: 230px;
    height: fill-available;
    flex-direction: column;
    align-items: flex-start;
    justify-content: flex-start;
    position: relative;
    padding: 10px;
    flex: 1;
    resize: both;
`
const TooltipAnnotionContainer = styled.div`
    display: flex;
    width: 100%;
    min-width: 400px;
    box-sizing: border-box;
    min-height: 200px;
    height: 100%;
    height: fill-available;
    flex-direction: column;
    align-items: flex-start;
    justify-content: flex-start;
    position: relative;
    flex: 1;
`

const ListsContainer = styled.div`
    width: fill-available;
    padding-top: 10px;
`

const ColorIndicator = styled.div<{ color: string }>`
    background-color: ${(props) => props.color};
    border-radius: 50%;
    height: 16px;
    width: 16px;
    margin-right: 5px;
`

const TopSection = styled.div`
    display: flex;
    align-items: center;
    justify-content: space-between;
    color: ${(props) => props.theme.colors.white};
    font-weight: bold;
    padding: 15px 15px 0 15px;
    font-size: 14px;
`
