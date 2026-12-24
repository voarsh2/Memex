import type { HighlightColor } from '../common-ui/components/highlightColorPicker/types'

export interface AnnotationFunctions {
    askAI?(
        highlightedText: string,
        prompt: string,
        instaExecutePrompt?: boolean,
    ): void
    createHighlight(
        selection?: PseudoSelection,
        shouldShare?: boolean | null,
        shouldCopyShareLink?: boolean | null,
        drawRectangle?: boolean | null,
        highlightColor?: HighlightColor['id'],
        preventHideTooltip?: boolean,
    ): Promise<any | null>
    createAnnotation(
        selection: PseudoSelection,
        shouldShare: boolean,
        shouldCopyShareLink: boolean,
        showSpacePicker?: boolean,
        commentText?: string,
    ): Promise<void>
    getHighlightColorsSettings?: () => Promise<HighlightColor[]>
    saveHighlightColorsSettings?: (newStateInput) => Promise<[]>
    openPDFinViewer?: (url: string) => Promise<void>
    createYoutubeTimestamp?(commentText?: string): void
    askAIwithMediaRange?: (
        range: { from: number; to: number },
        prompt: string,
    ) => void
    deleteAnnotation?: (annotationId: string) => Promise<void>
    tooltip: {
        getState(): Promise<boolean>
        setState(value: boolean): Promise<void>
    }
    shouldInitTooltip?: boolean
}

export interface PseudoSelection {
    anchorNode: Node | null
    anchorOffset: number
    focusNode: Node | null
    focusOffset: number
    isCollapsed: boolean
    rangeCount: number
    type: string
    ranges: Range[]
    toString: () => string
    getRangeAt: (index: number) => Range
    containsNode: (node: Node, allowPartialContainment?: boolean) => boolean
    // Implement other methods as needed
}
