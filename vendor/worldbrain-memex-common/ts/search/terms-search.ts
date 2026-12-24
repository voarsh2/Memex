import type {
    IntermediarySearchResult,
    ResultDataByPage,
    UnifiedTermsSearchParams,
} from './types'
import {
    filterUnifiedSearchResultsByFilters,
    sliceSearchResult,
    sortSearchResult,
} from './utils'
import groupBy from 'lodash/groupBy'
import { processCJKCharacters } from '@worldbrain/memex-stemmer/ts/transform-page-text'

export async function unifiedTermsSearch(
    params: UnifiedTermsSearchParams,
): Promise<IntermediarySearchResult> {
    const resultDataByPage: ResultDataByPage = new Map()

    const [pages, annotations] = await Promise.all([
        params.queryPages(params.terms, params.phrases),
        params.queryAnnotations(params.terms, params.phrases),
    ])

    // Add in all the annotations to the results
    const annotsByPage = groupBy(annotations, (a) => a.pageUrl)
    for (const [pageId, annots] of Object.entries(annotsByPage)) {
        const sortedAnnots = annots.sort(
            (a, b) => b.lastEdited.valueOf() - a.lastEdited.valueOf(),
        )
        resultDataByPage.set(pageId, {
            annotations: sortedAnnots,
            // This gets overwritten in the next loop by the latest visit/bookmark time (if exist in this results "page")
            latestPageTimestamp: sortedAnnots[0].lastEdited.valueOf(),
            oldestTimestamp: 0,
        })
    }

    // Add in all the pages to the results
    for (const { id, latestTimestamp } of pages) {
        const annotations = resultDataByPage.get(id)?.annotations ?? []
        resultDataByPage.set(id, {
            annotations,
            latestPageTimestamp: latestTimestamp,
            oldestTimestamp: 0,
        })
    }

    await filterUnifiedSearchResultsByFilters(
        params.storageManager,
        resultDataByPage,
        params,
    )

    // Paginate!
    const sortedResultPages = sortSearchResult(resultDataByPage)
    const paginatedResults = sliceSearchResult(sortedResultPages, params)

    return {
        oldestResultTimestamp: null,
        resultDataByPage: paginatedResults,
        resultsExhausted: paginatedResults.size < params.limit,
    }
}

export const splitQueryIntoTerms = (
    query: string,
): {
    terms: string[]
    phrases: string[]
    inTitle: boolean
    inContent: boolean
    inHighlight: boolean
    inComment: boolean
    matchTermsFuzzyStartsWith: boolean
} => {
    let discreteTerms = new Set<string>()
    let phrases = new Set<string>()
    let queryString = query.trim().toLocaleLowerCase()
    let inTitle = true
    let inContent = true
    let inHighlight = true
    let inComment = true
    let matchTermsFuzzyStartsWith = false

    if (queryString.includes('*')) {
        matchTermsFuzzyStartsWith = true
        queryString = queryString.replace(/\*/g, '')
    }
    let matches = queryString.match(/"[^"]+"/g)
    matches?.forEach((match) => {
        phrases.add(match.slice(1, -1))
        queryString = queryString.replace(match, ' ')
    })
    queryString = queryString.replace(/\s+/g, ' ').trim()
    queryString = processCJKCharacters(queryString)

    // First split by double quotes, then by spaces on non-double quoted phrases
    let terms = queryString.split(' ').filter(Boolean)
    for (let term of terms) {
        let subTerms = term.split(/\s+/).filter(Boolean)
        subTerms.forEach((subTerm) => {
            switch (subTerm) {
                case 'intitle':
                    inTitle = true
                    inContent = false
                    inHighlight = false
                    inComment = false
                    break
                case 'incontent':
                    inTitle = false
                    inContent = true
                    inHighlight = false
                    inComment = false
                    break
                case 'inhighlight':
                    inTitle = false
                    inContent = false
                    inHighlight = true
                    inComment = false
                    break
                case 'incomment':
                    inTitle = false
                    inContent = false
                    inHighlight = false
                    inComment = true
                    break
                default:
                    discreteTerms.add(subTerm)
            }
        })
    }
    return {
        terms: [...discreteTerms],
        phrases: [...phrases],
        inTitle,
        inContent,
        inHighlight,
        inComment,
        matchTermsFuzzyStartsWith,
    }
}
