import type {
    StandardSearchResponse,
    SearchResultPage,
    SearchResultAnnotation,
} from 'src/search/background/types'
import type { UnifiedSearchPaginationParams } from '@worldbrain/memex-common/ts/search/types'
import type {
    PageData,
    PageResult,
    NoteData,
    NoteResult,
    NoteFormState,
    RootState,
    NestedResults,
    NotesType,
} from './types'
import type { Annotation } from 'src/annotations/types'
import { PAGE_SEARCH_DUMMY_DAY } from '../constants'
import {
    sortByPagePosition,
    AnnotationsSorter,
} from 'src/sidebar/annotations-sidebar/sorting'
import {
    initNormalizedState,
    mergeNormalizedStates,
} from '@worldbrain/memex-common/ts/common-ui/utils/normalized-state'
import { isMemexPageAPdf } from '@worldbrain/memex-common/ts/page-indexing/utils'
import { formateCalendarTime } from '@worldbrain/memex-common/ts/utils/date-time'
import type {
    PageAnnotationsCacheInterface,
    RGBAColor,
    UnifiedAnnotation,
} from 'src/annotations/cache/types'
import { getAnnotationPrivacyState } from 'src/content-sharing/utils'

export const notesTypeToString = (type: NotesType): string => {
    if (type === 'user') {
        return 'Your notes'
    }
    if (type === 'followed') {
        return 'Shared with me'
    }
    return 'Results'
}

export const stringToNotesType = (str: string): NotesType => {
    if (str === 'Your notes') {
        return 'user'
    }
    if (str === 'Shared with me') {
        return 'followed'
    }
    return 'search'
}

export const formatDayGroupTime = (day: number) =>
    formateCalendarTime(day, {
        sameDay: '[Today]',
        lastDay: '[Yesterday]',
        lastWeek: '[Last] dddd',
        sameElse: 'dddd, DD MMMM, YYYY',
    })

export const getInitialFormState = (
    inputValue = '',
    bodyInputValue?: string,
): NoteFormState => ({
    tags: [],
    lists: [],
    inputValue,
    isTagPickerShown: false,
    isListPickerShown: false,
    bodyInputValue: bodyInputValue,
    isShown: false,
})

export const areAllNotesShown = ({ results }: RootState): boolean => {
    for (const { pages, day } of Object.values(results)) {
        const pageIdsWithNotes = pages.allIds.filter((pageId) => {
            const page = results[day].pages.byId[pageId]
            return page.noteIds[page.notesType].length > 0
        })

        for (const pageId of pageIdsWithNotes) {
            if (!results[day].pages.byId[pageId].areNotesShown) {
                return false
            }
        }
    }
    return true
}

export const bindFunctionalProps = <
    Props = { [key: string]: (...args: any) => any },
    BoundProps = { [key: string]: (...args: any) => any },
>(
    props: Props,
    ...args
): BoundProps => {
    const boundProps = {} as BoundProps

    for (const [key, fn] of Object.entries(props)) {
        boundProps[key] = fn(...args)
    }

    return boundProps
}

export const getInitialPageResultState = (
    pageId: string,
    pageResultId: string,
    noteIds: string[] = [],
    areNotesShown: boolean,
): PageResult => ({
    pageId,
    pageResultId,
    notesType: 'user',
    activePage: undefined,
    areNotesShown: areNotesShown ?? true,
    isTagPickerShown: false,
    isShareMenuShown: false,
    isCopyPasterShown: false,
    listPickerShowStatus: 'hide',
    loadNotesState: 'pristine',
    newNoteForm: getInitialFormState(),
    noteIds: { user: noteIds, followed: [], search: [] },
    hoverState: null,
    copyLoadingState: 'pristine',
    editTitleState: null,
})

export const getInitialNoteResultState = (
    inputValue?: string,
    bodyInputValue?: string,
): NoteResult => ({
    isEditing: false,
    isBodyEditing: false,
    areRepliesShown: false,
    isTagPickerShown: false,
    listPickerShowStatus: 'hide',
    shareMenuShowStatus: 'hide',
    isCopyPasterShown: false,
    editNoteForm: getInitialFormState(inputValue, bodyInputValue),
    copyLoadingState: 'pristine',
})

const pageResultToPageData = (
    pageResult: SearchResultPage,
    cache: PageAnnotationsCacheInterface,
): PageData => {
    const isPdf = isMemexPageAPdf(pageResult)
    const lists = pageResult.lists
        .map((localListId) => cache.getListByLocalId(localListId)?.unifiedId)
        .filter((id) => id != null)
    return {
        lists,
        fullUrl: pageResult.fullUrl,
        fullTitle: pageResult.fullTitle,
        text: pageResult.text,
        normalizedUrl: pageResult.url,
        favIconURI: pageResult.favIcon,
        displayTime: pageResult.displayTime,
        hasNotes: pageResult.annotations.length > 0,
        type: isPdf ? 'pdf' : 'page',
        fullPdfUrl: isPdf ? pageResult.fullPdfUrl! : undefined,
        totalAnnotationCount: pageResult.totalAnnotationsCount,
        isInFocus: false,
        copyMatch: pageResult.copyMatch,
    }
}

const annotationToNoteData = (
    annotation: SearchResultAnnotation,
    cache: PageAnnotationsCacheInterface,
): NoteData & NoteResult => {
    const lists =
        annotation.lists
            ?.map(
                (localListId) => cache.getListByLocalId(localListId)?.unifiedId,
            )
            .filter((id) => id != null) ?? []
    const privacyState = getAnnotationPrivacyState(annotation.privacyLevel)
    return {
        url: annotation.url,
        pageUrl: annotation.pageUrl,
        highlight: annotation['body'],
        pageVersionId: annotation.pageVersionId,
        comment: annotation.comment,
        tags: [],
        lists,
        selector: annotation['selector'],
        color: annotation['color'],
        createdWhen: annotation.createdWhen,
        displayTime: new Date(
            annotation.lastEdited ?? annotation.createdWhen,
        ).getTime(),
        isEdited: annotation.lastEdited != null,
        isShared: privacyState.public,
        isBulkShareProtected: privacyState.protected,
        ...getInitialNoteResultState(),
        editNoteForm: {
            inputValue: annotation.comment ?? '',
            bodyInputValue: annotation['body'] ?? '',
            tags: [],
            lists,
            isTagPickerShown: false,
            isListPickerShown: false,
            isShown: false,
        },
    }
}

export const formPageSearchResultId = (
    pageId: string,
    resultsPage: number,
): string => `${resultsPage}-${pageId}`

/** A note from the cache, as a result lists it */
export const cachedNoteToNoteData = (
    note: UnifiedAnnotation,
): NoteData & NoteResult => {
    const data = annotationToNoteData(
        {
            url: note.localId,
            pageUrl: note.normalizedPageUrl,
            body: note.body,
            comment: note.comment,
            selector: note.selector,
            color: note.color as string,
            createdWhen: new Date(note.createdWhen),
            lastEdited: new Date(note.lastEdited),
            privacyLevel: note.privacyLevel,
            pageVersionId: note.pageVersionId,
        } as SearchResultAnnotation,
        null,
    )
    const lists = note.unifiedListIds
    return { ...data, lists, editNoteForm: { ...data.editNoteForm, lists } }
}

export const pageSearchResultToState = (
    result: StandardSearchResponse,
    params: UnifiedSearchPaginationParams,
    cache: PageAnnotationsCacheInterface,
    areNotesShown: boolean,
): Pick<
    RootState,
    'results' | 'noteData' | 'pageData' | 'pageIdToResultIds'
> => {
    const pageData = initNormalizedState<PageData>()
    const noteData = initNormalizedState<NoteData & NoteResult>()
    const pageResults = initNormalizedState<PageResult>()
    const pageIdToResultIds: RootState['pageIdToResultIds'] = {}

    for (const pageResult of result.docs) {
        const pageId = pageResult.url
        const resultId = formPageSearchResultId(pageId, params.skip)
        const existingResultIds = pageIdToResultIds[pageId] ?? []
        pageIdToResultIds[pageId] = [...existingResultIds, resultId]

        const sortedAnnots = pageResult.annotations.sort(sortByPagePosition)
        const noteIds = sortedAnnots.map((a) => a.url)

        pageData.byId[pageId] = pageResultToPageData(pageResult, cache)
        pageResults.byId[resultId] = getInitialPageResultState(
            pageId,
            resultId,
            noteIds,
            areNotesShown,
        )

        pageData.allIds.push(pageId)
        pageResults.allIds.push(resultId)

        for (const annotation of sortedAnnots) {
            noteData.allIds.push(annotation.url)
            noteData.byId[annotation.url] = annotationToNoteData(
                annotation,
                cache,
            )
        }
    }

    return {
        noteData,
        pageData,
        pageIdToResultIds,
        results: {
            [PAGE_SEARCH_DUMMY_DAY]: {
                day: PAGE_SEARCH_DUMMY_DAY,
                pages: pageResults,
            },
        },
    }
}

export const mergeSearchResults = (
    ...toMerge: NestedResults[]
): NestedResults => {
    const merged: NestedResults = {}

    for (const results of toMerge) {
        for (const { day, pages } of Object.values(results)) {
            if (!merged[day]) {
                merged[day] = {
                    day,
                    pages: initNormalizedState(),
                }
            }

            merged[day].pages = mergeNormalizedStates(merged[day].pages, pages)
        }
    }

    return merged
}

/** A page's notes in the order shown: last edited first, unless chosen */
export const sortNotes = (
    noteIds: string[],
    noteData: RootState['noteData'],
    sorter?: AnnotationsSorter,
) =>
    [...noteIds].sort((a, b) =>
        sorter
            ? sorter(noteData.byId[a], noteData.byId[b])
            : noteData.byId[b].displayTime - noteData.byId[a].displayTime,
    )

/**
 * The IDs a shift-click can range over, as shown: pages range across all
 * results, notes within their own page
 */
export function getShownIdGroups(
    { results, noteData }: RootState,
    type: 'pages' | 'notes',
): string[][] {
    const pageResults = Object.values(results).map((day) => day.pages)
    return type === 'pages'
        ? [
              pageResults.flatMap((pages) =>
                  // allIds are IDs of results, not of pages
                  pages.allIds.map((id) => pages.byId[id].pageId),
              ),
          ]
        : pageResults.flatMap((pages) =>
              Object.values(pages.byId).map((page) =>
                  sortNotes(page.noteIds.user, noteData, page.notesSorter),
              ),
          )
}
