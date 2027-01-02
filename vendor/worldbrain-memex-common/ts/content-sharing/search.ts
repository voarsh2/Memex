import { SharedListEntry } from './types'
import type { ConsumptionFilter } from '../consumption-progress/filter'

export const SHARED_LIST_ENTRY_SEARCH_ROUTE = '/search/shared-list-entry'
export const SHARED_LIST_ENTRY_SEARCH_PAGE_SIZE = 25

export interface SharedListEntrySearchRequest {
    query: string
    sharedListIds: string[]
    creators?: string[]
    domains?: string[]
    /** Only pages of this kind, such as 'videos' */
    contentType?: string
    /** Personal-state constraint applied by the authenticated library adapter. */
    consumptionFilter?: ConsumptionFilter
    fromTimestamp?: number
    toTimestamp?: number
    page?: number // starts from 1
    pageSize?: number
}
export interface SharedListEntrySearchResponse {
    sharedListEntries: SharedListEntrySearchResult[]
}
export type SharedListEntrySearchResult = {
    id: string
    creator: string
    sharedList: string
} & Pick<
    SharedListEntry,
    | 'entryTitle'
    | 'normalizedUrl'
    | 'originalUrl'
    | 'createdWhen'
    | 'updatedWhen'
>
