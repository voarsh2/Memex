import type { AnnotationPrivacyLevels } from '../../annotations/types'
import type { Orderable } from '../../utils/item-ordering'

export interface Page {
    url: string
    fullUrl: string
    domain: string
    hostname: string
    canonicalUrl?: string
    text: string
    lang?: string
    fullTitle?: string
}

export interface Visit {
    /** Normalized page URL, corresponding to the field with the same name on `pages` collection. */
    url: string
    time: number
}

export interface Bookmark {
    /** Normalized page URL, corresponding to the field with the same name on `pages` collection. */
    url: string
    time: number
}

export type Annotation = NoteAnnotation | HighlightAnnotation

export type HighlightAnnotation = AnnotationCore & {
    color?: string
    body: string
    selector: any
}

export type NoteAnnotation = AnnotationCore & { comment: string }

interface AnnotationCore {
    url: string
    /** This field acts as a reference to the associated parent page object. */
    pageUrl: string
    comment?: string
    pageTitle?: string
    lastEdited: Date
    createdWhen: Date
    /** The stored copy of the page this was made on */
    pageVersionId?: string
}

export interface AnnotationPrivacyLevel {
    id: number
    annotation: string
    privacyLevel: AnnotationPrivacyLevels
    createdWhen: Date
    updatedWhen: Date | null
}

export interface SharedAnnotationMetadata {
    localId: string
    remoteId: string
    excludeFromLists?: boolean
}

export interface CustomList {
    id: number
    name: string
    searchableName: string
    isDeletable?: boolean
    isNestable?: boolean
    createdAt: Date
}

export interface CustomListTree extends Orderable {
    id: number
    listId: number | null
    linkTarget: number | null
    /** A materialized path, containing IDs of all ancestors of this tree delimited by comma in order from oldest to youngest. e.g., "a,b,c" */
    path: string | null
    parentListId: number | null
    createdWhen: number
    updatedWhen: number
}

export interface CustomListDescription {
    listId: number
    description: string
}

export interface ListEntry {
    listId: number
}

export interface PageListEntry extends ListEntry {
    fullUrl: string
    /** FK pointing to `pages` collection. */
    pageUrl: string
    createdAt: Date
}

export interface AnnotationListEntry extends ListEntry {
    /** FK pointing to `annotations` collection. */
    url: string
    createdAt: Date
}

export interface PageMetadata {
    normalizedPageUrl: string
    doi?: string
    title?: string
    annotation?: string
    sourceName?: string
    journalName?: string
    journalPage?: string
    journalIssue?: string
    journalVolume?: string
    previewImageUrl?: string
    description?: string
    releaseDate?: number
    accessDate: number
}

export interface PageEntity extends Orderable {
    id: number
    normalizedPageUrl: string
    name: string
    isPrimary: boolean
    additionalName?: string
}

export interface FavIcon {
    hostname: string
    favIcon: Blob
}
