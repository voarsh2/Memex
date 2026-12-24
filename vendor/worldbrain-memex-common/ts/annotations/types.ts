import type { AutoPk } from '../storage/types'
import type { UserReference } from '../web-interface/types/users'
import { AnnotationClickHandler } from '../in-page-ui/highlighting/types'
import { HighlightColor } from '../common-ui/components/highlightColorPicker/types'

export interface Descriptor {
    strategy: string
    content: any
}

export interface Anchor {
    quote?: string
    descriptor?: Descriptor
    dimensions?: [number, number]
    pageNumber?: number
    position?: [number, number]
}

export interface PdfScreenshotAnchor {
    pageNumber: number
    position: [number, number]
    dimensions: [number, number]
    annotationId?: AutoPk
    onClickAction?: AnnotationClickHandler
}

export type SelectorDescriptorType =
    | 'TextPositionSelector'
    | 'RangeSelector'
    | 'TextQuoteSelector'

export enum AnnotationPrivacyLevels {
    PROTECTED = 0,
    PRIVATE = 100,
    SHARED = 200,
    SHARED_PROTECTED = 300,
}

export interface AnnotationPrivacyState {
    protected: boolean
    public: boolean
}

export interface AnnotationCreateData {
    comment?: string
    body?: string
    selector?: Anchor
    fullPageUrl: string
    shouldShare?: boolean
    shouldCopyShareLink?: boolean
    creator?: UserReference
    createdWhen: number
    updatedWhen: number
    color?: HighlightColor['id']
}

export type RGBAColor = {
    r: number
    g: number
    b: number
    a: number
}
