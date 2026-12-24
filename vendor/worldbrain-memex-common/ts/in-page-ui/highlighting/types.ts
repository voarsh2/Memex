import type { AutoPk } from '../../storage/types'
import type { Anchor, RGBAColor } from '../../annotations/types'
import type { UserReference } from '../../web-interface/types/users'
import type { HighlightColor } from '../../common-ui/components/highlightColorPicker/types'
import { PseudoSelection } from '../types'

export interface RenderableAnnotation {
    id: AutoPk
    selector?: Anchor
    color?: HighlightColor['id']
}

export interface HighlightRendererInterface {
    renderHighlights: (
        highlights: RenderableAnnotation[],
        onClick: AnnotationClickHandler,
        opts?: {
            temp?: boolean
            removeExisting?: boolean
            dontWatchForRerenders?: boolean
        },
    ) => Promise<void>
    renderHighlight: (
        highlight: RenderableAnnotation,
        onClick: AnnotationClickHandler,
        opts?: {
            temp?: boolean
            isPdf?: boolean
        },
    ) => Promise<boolean>
    highlightAndScroll: (annotation: RenderableAnnotation) => Promise<void>
    resetHighlightsStyles: () => void
    removeAnnotationHighlight: (
        annotation: Pick<RenderableAnnotation, 'id'>,
    ) => void
    saveAndRenderHighlight: (
        params: SaveAndRenderHighlightDeps,
    ) => Promise<{ annotationId: AutoPk; createPromise: Promise<void> }>
}

export type AnnotationClickHandler = (params: {
    annotationId?: AutoPk
    openInEdit?: boolean
}) => Promise<void>

export interface SaveAndRenderHighlightDeps {
    getFullPageUrl: () => Promise<string>
    getSelection: PseudoSelection | null
    onClick: AnnotationClickHandler
    currentUser?: UserReference
    openInEditMode?: boolean
    shouldShare?: boolean
    shouldCopyShareLink?: boolean
    isPdf?: boolean
    screenshotAnchor?: Anchor
    screenshotImage?: any
    imageSupport?: any
    highlightColor?: HighlightColor['id']
    anchor?: Anchor
    highlightColorSettings: HighlightColor[]
}

export interface UndoHistoryEntry {
    url: string
    id: AutoPk
    type: 'annotation' | 'pagelistEntry'
}
