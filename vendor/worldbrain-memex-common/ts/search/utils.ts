import type StorageManager from '@worldbrain/storex/ts'
import type {
    ResultDataByPage,
    UnifiedSearchPageResultData,
    UnifiedSearchPaginationParams,
    UnifiedSearchParams,
} from './types'
import type {
    AnnotationListEntry,
    AnnotationPrivacyLevel,
    ListEntry,
    PageListEntry,
} from '../types/core-data-types/client'
import { AnnotationPrivacyLevels } from '../annotations/types'
import { isUrlAnEventPage } from '../unified-search/utils'
import { isUrlATweet } from '../twitter-integration/utils'
import { isUrlMemexSupportedVideo } from '../utils/youtube-url'
import { isMemexPageAPdf } from '../page-indexing/utils'
import fromPairs from 'lodash/fromPairs'
import partition from 'lodash/partition'
import groupBy from 'lodash/groupBy'

export const needToFilterSearchByUrl = (params: UnifiedSearchParams): boolean =>
    params.filterByDomains.length > 0 ||
    params.filterByPDFs ||
    params.filterByVideos ||
    params.filterByTweets ||
    params.filterByEvents ||
    params.omitPagesWithoutAnnotations

export const sortSearchResult = (resultDataByPage: ResultDataByPage) =>
    [...resultDataByPage].sort(
        ([, a], [, b]) =>
            Math.max(
                b.latestPageTimestamp,
                b.annotations[0]?.lastEdited.valueOf() ?? 0,
            ) -
            Math.max(
                a.latestPageTimestamp,
                a.annotations[0]?.lastEdited.valueOf() ?? 0,
            ),
    )

export const sliceSearchResult = (
    resultDataByPage: Array<[string, UnifiedSearchPageResultData]>,
    { limit, skip }: UnifiedSearchPaginationParams,
): ResultDataByPage => {
    // NOTE: Current implementation ignores annotation count, and simply paginates by the number of pages in the results
    return new Map(resultDataByPage.slice(skip, skip + limit))
}

export async function filterUnifiedSearchResultsByFilters(
    storageManager: StorageManager,
    resultDataByPage: ResultDataByPage,
    params: UnifiedSearchParams,
): Promise<void> {
    const needToFilterByUrl = needToFilterSearchByUrl(params)
    if (
        !needToFilterByUrl &&
        !resultDataByPage.size &&
        !params.filterByListIds.length
    ) {
        return
    }
    const pageIdsToFilterOut = new Set<string>()

    // Perform any specified URL filters. These are all relatively simple URL tests
    if (needToFilterByUrl) {
        resultDataByPage.forEach(({ annotations }, pageId) => {
            // prettier-ignore
            const shouldFilterOutPage =
                (params.omitPagesWithoutAnnotations && !annotations.length) ||
                (params.filterByEvents && !isUrlAnEventPage(pageId)) ||
                (params.filterByTweets && !isUrlATweet(pageId)) ||
                (params.filterByVideos && !isUrlMemexSupportedVideo(pageId)) ||
                (params.filterByPDFs && !isMemexPageAPdf({ url: pageId })) ||
                // Does an OR filter on supplied domains
                (params.filterByDomains.length &&
                    !params.filterByDomains.reduce((acc, domain) => {
                        const domainRegexp = new RegExp(
                            `^(\\w+\\.)?${domain}`, // This allows for subdomains
                        )
                        return acc || domainRegexp.test(pageId)
                    }, false))

            if (shouldFilterOutPage) {
                pageIdsToFilterOut.add(pageId)
            }
        })
    }
    pageIdsToFilterOut.forEach((id) => resultDataByPage.delete(id))

    if (!resultDataByPage.size || !params.filterByListIds.length) {
        return
    }

    // AND'd filter by lists is more tricky...
    const allAnnotIds: string[] = []
    const pageIdByAnnotId = new Map<string, string>()
    resultDataByPage.forEach(({ annotations }, pageId) =>
        annotations.forEach((annot) => {
            allAnnotIds.push(annot.url)
            pageIdByAnnotId.set(annot.url, pageId)
        }),
    )

    // 1. Need to lookup annot privacy level data to know whether they inherit parent page lists or not
    const privacyLevels: AnnotationPrivacyLevel[] = await storageManager
        .collection('annotationPrivacyLevels')
        .findObjects<AnnotationPrivacyLevel>({
            annotation: { $in: allAnnotIds },
        })
    const privacyLevelsByAnnotId = fromPairs(
        privacyLevels.map((p) => [p.annotation, p.privacyLevel]),
    )

    let [selectivelySharedAnnotIds, autoSharedAnnotIds] = partition(
        allAnnotIds,
        (id) =>
            [
                AnnotationPrivacyLevels.PROTECTED,
                AnnotationPrivacyLevels.PRIVATE,
            ].includes(privacyLevelsByAnnotId[id]),
    )

    const hasEntriesForAllFilteredLists = (
        entries: ListEntry[] = [],
    ): boolean => {
        const listsWithEntries = entries.map((e) => e.listId)
        return params.filterByListIds.reduce(
            (acc, listId) => acc && listsWithEntries.includes(listId),
            true,
        )
    }

    // 2. Filter down selectively-shared annotations
    const annotListEntries = await storageManager
        .collection('annotListEntries')
        .findObjects<AnnotationListEntry>({
            listId: { $in: params.filterByListIds },
            url: { $in: selectivelySharedAnnotIds },
        })
    const annotListEntriesByAnnotId = groupBy(annotListEntries, (e) => e.url)
    selectivelySharedAnnotIds = selectivelySharedAnnotIds.filter((id) =>
        hasEntriesForAllFilteredLists(annotListEntriesByAnnotId[id]),
    )

    // 3. Filter down auto-shared annotations
    const pageListEntries = await storageManager
        .collection('pageListEntries')
        .findObjects<PageListEntry>({
            listId: { $in: params.filterByListIds },
            pageUrl: { $in: [...resultDataByPage.keys()] },
        })
    const pageListEntriesByPageId = groupBy(pageListEntries, (e) => e.pageUrl)
    autoSharedAnnotIds = autoSharedAnnotIds.filter((id) =>
        hasEntriesForAllFilteredLists(
            pageListEntriesByPageId[pageIdByAnnotId.get(id)],
        ),
    )

    // 4. Apply annotation filtering to the results, and filter out any pages not in lists without remaining annotations
    resultDataByPage.forEach((data, pageId) => {
        data.annotations = data.annotations.filter(
            (annot) =>
                selectivelySharedAnnotIds.includes(annot.url) ||
                autoSharedAnnotIds.includes(annot.url),
        )
        if (
            !data.annotations.length &&
            !hasEntriesForAllFilteredLists(pageListEntriesByPageId[pageId])
        ) {
            pageIdsToFilterOut.add(pageId)
        }
    })
    pageIdsToFilterOut.forEach((id) => resultDataByPage.delete(id))
}
