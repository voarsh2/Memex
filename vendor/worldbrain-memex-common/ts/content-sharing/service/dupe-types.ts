// TODO: replace these with ones used across the codebases (trying not to export these to add to the pool of excess types for our core data types)
export interface AnnotListEntry {
    url: string
    listId: number
}
export interface PageListEntry {
    fullUrl: string
    pageUrl: string
    listId: number
}
export interface Annotation {
    url: string
    pageUrl: string
}
export interface List {
    id: number
    name: string
}
