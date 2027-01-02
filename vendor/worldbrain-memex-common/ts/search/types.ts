import type { Annotation } from '../types/core-data-types/client'
import type StorageManager from '@worldbrain/storex/ts'
import type { ConsumptionFilter } from '../consumption-progress/filter'

export interface TermsSearchOpts {
    /** Set to enable fuzzy startsWith terms matching, instead of exact match. */
    matchTermsFuzzyStartsWith?: boolean
    matchPageText?: boolean
    matchPageTitleUrl?: boolean
    matchHighlights?: boolean
    matchNotes?: boolean
}

export type UnifiedSearchParams = TermsSearchOpts & {
    query: string
    terms?: string[]
    phrases?: string[]
    fromWhen?: number
    untilWhen?: number
    filterByDomains: string[]
    filterByListIds: number[]
    filterByPDFs?: boolean
    filterByVideos?: boolean
    filterByTweets?: boolean
    filterByEvents?: boolean
    omitPagesWithoutAnnotations?: boolean
    /** Order a terms search by how well pages match, rather than newest first */
    bestMatchFirst?: boolean
    /** Do not ask a sync server for further matches */
    deviceOnly?: boolean
    /** Personal consumption state, composed with the other search constraints. */
    consumptionFilter?: ConsumptionFilter
}

export interface UnifiedSearchPaginationParams {
    skip: number
    limit: number
}

export type UnifiedTermsSearchParams = UnifiedSearchParams &
    UnifiedSearchPaginationParams & {
        storageManager: StorageManager
        queryPages: (
            terms: string[],
            phrases?: string[],
        ) => Promise<Array<{ id: string; latestTimestamp: number }>>
        queryAnnotations: (
            terms: string[],
            phrases?: string[],
        ) => Promise<UnifiedSearchPageResultData['annotations']>
    }

export type UnifiedSearchPageResultData = {
    annotations: Pick<Annotation, 'url' | 'pageUrl' | 'lastEdited'>[]
    /**
     * Contains the latest timestamp associated with the page bookmark or visits. Not annotation.
     * Used primarily for sorting and display in UI.
     */
    latestPageTimestamp: number
    /**
     * Contains the oldest timestamp associated with the page, including bookmarks, visits, or annotations.
     * Used for paging back through blank search results (oldest timestamp of batch N is the upper bound for batch N+1)
     */
    oldestTimestamp: number
}

export type ResultDataByPage = Map<string, UnifiedSearchPageResultData>

export type IntermediarySearchResult = {
    resultsExhausted: boolean
    resultDataByPage: ResultDataByPage
    /** Always null for terms search. */
    oldestResultTimestamp: number | null
}
