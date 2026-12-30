import type { PageVersion } from 'src/page-versions/types'
import type { CopyMatch } from './types'
import type Storex from '@worldbrain/storex/ts'
import type {
    UnifiedTermsSearchParams,
    TermsSearchOpts,
} from '@worldbrain/memex-common/ts/search/types'
import type { SearchParams as OldSearchParams } from '../types'
import type {
    Page,
    Visit,
    Bookmark,
    Annotation,
} from '@worldbrain/memex-common/ts/types/core-data-types/client'
import type { DexieStorageBackend } from '@worldbrain/storex-backend-dexie'
import type { WhereClause, default as Dexie } from 'dexie'
import { processCJKCharacters } from '@worldbrain/memex-stemmer/ts/transform-page-text'

export const reshapeParamsForOldSearch = (params): OldSearchParams => ({
    lists: params.collections,
    bookmarks: params.bookmarksOnly,
    domains: params.domainsInc,
    domainsExclude: params.domainsExc,
    tags: params.tagsInc,
    tagsExc: params.tagsExc,
    terms: params.termsInc,
    termsExclude: params.termsExc,
    limit: params.limit,
    skip: params.skip,
    startDate: Number(params.startDate) || undefined,
    endDate: Number(params.endDate) || undefined,
})

export const reshapeAnnotForDisplay = ({
    url,
    pageUrl,
    body,
    comment,
    createdWhen,
    tags,
    hasBookmark,
}) => ({
    url,
    pageUrl,
    body,
    comment,
    createdWhen,
    tags: tags.map((tag) => tag.name),
    hasBookmark,
})

export const reshapePageForDisplay = (page) => ({
    url: page.url,
    fullUrl: page.fullUrl,
    title: page.fullTitle,
    text: page.text,
    hasBookmark: page.hasBookmark,
    screenshot: page.screenshot,
    favIcon: page.favIcon,
    annotations: page.annotations ?? [],
    tags: page.tags,
    lists: page.lists,
    displayTime: page.displayTime,
    annotsCount: page.annotsCount,
})

/** Given separate result sets of the same type, gets the intersection of them / ANDs them together by ID */
const intersectResults = (results: string[][]): string[] =>
    !results.length
        ? []
        : results.reduce((a, b) => {
              const ids = new Set(b)
              return a.filter((id) => ids.has(id))
          })

// Handles switching between fuzzy and exact term matching
const queryByTerm = <T, PK>(
    clause: WhereClause<T, PK>,
    term: string,
    opts: Pick<TermsSearchOpts, 'matchTermsFuzzyStartsWith'>,
) =>
    opts.matchTermsFuzzyStartsWith
        ? clause.startsWith(term)
        : clause.equals(term)

/**
 * The keys of what has the term in any of the indexes. Each index is read by
 * itself: Dexie's `or()` steps through the matches one at a time instead.
 */
const keysWithTerm = async <T>(
    table: Dexie.Table<T, string>,
    indexes: string[],
    term: string,
    opts: Pick<TermsSearchOpts, 'matchTermsFuzzyStartsWith'>,
): Promise<string[]> => {
    const found = await Promise.all(
        indexes.map((index) =>
            queryByTerm(table.where(index), term, opts).primaryKeys(),
        ),
    )
    return [...new Set(found.flat())]
}

export const queryAnnotationsByTerms =
    (
        storageManager: Storex,
        opts: TermsSearchOpts,
    ): UnifiedTermsSearchParams['queryAnnotations'] =>
    async (terms, phrases = []) => {
        if (!opts.matchHighlights && !opts.matchNotes) {
            return []
        }

        const dexie = (storageManager.backend as DexieStorageBackend)
            .dexieInstance
        const table = dexie.table<Annotation, string>('annotations')
        const resultsPerTerm = await Promise.all([
            ...terms.map((term) =>
                keysWithTerm(
                    table,
                    [
                        ...(opts.matchHighlights ? ['_body_terms'] : []),
                        ...(opts.matchNotes ? ['_comment_terms'] : []),
                    ],
                    term,
                    opts,
                ),
            ),
            ...phrases.map((phrase) =>
                table
                    .filter((a) => {
                        const inComment = a.comment
                            ?.toLocaleLowerCase()
                            .includes(phrase)
                        const inHighlight =
                            'body' in a
                                ? a.body?.toLocaleLowerCase().includes(phrase)
                                : false
                        return inComment || inHighlight
                    })
                    .primaryKeys(),
            ),
        ])
        const matchingIds = intersectResults(resultsPerTerm)
        return table.bulkGet(matchingIds)
    }

export const queryPagesByTerms =
    (
        storageManager: Storex,
        opts: TermsSearchOpts,
        /** Further matches, such as a server's: told whether there are any here */
        findElsewhere?: (foundHere: boolean) => Promise<string[]>,
        /** Later versions of pages, whose text counts as the page's */
        copies?: Dexie.Table<PageVersion, string>,
    ): UnifiedTermsSearchParams['queryPages'] =>
    async (terms, phrases = []) => {
        if (!opts.matchPageText && !opts.matchPageTitleUrl) {
            return []
        }

        const dexie = (storageManager.backend as DexieStorageBackend)
            .dexieInstance
        const table = dexie.table<Page, string>('pages')
        const inCopies = copies && opts.matchPageText
        // Which page each copy is of, read from the index alone
        const pageOfCopy = new Map<string, string>()
        if (inCopies) {
            const byPage = () => copies.orderBy('normalizedUrl')
            const [ids, urls] = await Promise.all([
                byPage().primaryKeys(),
                byPage().keys(),
            ])
            ids.forEach((id, i) => pageOfCopy.set(id, urls[i] as string))
        }
        const orCopies = async (
            ofPages: Promise<string[]>,
            ofCopies: () => Promise<string[]>,
        ) => {
            if (!pageOfCopy.size) {
                return ofPages
            }
            const [pages, found] = await Promise.all([ofPages, ofCopies()])
            return [
                ...new Set([
                    ...pages,
                    ...found.map((id) => pageOfCopy.get(id)),
                ]),
            ]
        }

        const resultsPerTerm = await Promise.all([
            ...terms.map((term) =>
                orCopies(
                    keysWithTerm(
                        table,
                        [
                            ...(opts.matchPageText ? ['terms'] : []),
                            ...(opts.matchPageTitleUrl
                                ? ['urlTerms', 'titleTerms']
                                : []),
                        ],
                        term,
                        opts,
                    ),
                    () => keysWithTerm(copies, ['_text_terms'], term, opts),
                ),
            ),
            ...phrases.map((phrase) =>
                orCopies(
                    table
                        .filter((page) =>
                            page.text?.toLocaleLowerCase().includes(phrase),
                        )
                        .primaryKeys(),
                    () =>
                        copies
                            .filter((copy) =>
                                copy.text?.toLocaleLowerCase().includes(phrase),
                            )
                            .primaryKeys(),
                ),
            ),
        ])
        let matchingIds = intersectResults(resultsPerTerm)
        if (pageOfCopy.size) {
            // A copy can outlast its page
            const saved = await table.bulkGet(matchingIds)
            matchingIds = matchingIds.filter((_, i) => saved[i])
        }
        if (findElsewhere) {
            const others = await findElsewhere(matchingIds.length > 0)
            if (others.length) {
                // Only those on this device can be shown
                const here = new Set(await table.toCollection().primaryKeys())
                matchingIds = [
                    ...new Set([
                        ...matchingIds,
                        ...others.filter((url) => here.has(url)),
                    ]),
                ]
            }
        }

        // Get latest visit/bm for each page
        const latestTimestampByPageUrl = new Map<string, number>()
        const trackLatestTimestamp = ({ url, time }: Visit | Bookmark) =>
            latestTimestampByPageUrl.set(
                url,
                Math.max(time, latestTimestampByPageUrl.get(url) ?? 0),
            )
        const wanted = new Set(matchingIds)
        const [visits, bookmarks] = await Promise.all([
            dexie
                .table<Visit, [number, string]>('visits')
                .where('url')
                .anyOf(matchingIds)
                .toArray(),
            // Keyed by URL, so got directly
            dexie.table<Bookmark, string>('bookmarks').bulkGet(matchingIds),
        ])

        for (const { time, url } of visits) {
            if (wanted.has(url)) {
                trackLatestTimestamp({ url, time })
            }
        }
        bookmarks.filter(Boolean).forEach(trackLatestTimestamp)

        return matchingIds.map((id) => ({
            id,
            latestTimestamp: latestTimestampByPageUrl.get(id) ?? 0,
        }))
    }

/**
 * Scores pages by where the words are found: the title counts for most, then
 * the address and notes, then how often the text has them. A page with none of
 * the words as typed (the server's, by typo or meaning) comes just below a
 * title match, so that it can be seen at all.
 */
export const scoreMatches = async (
    storageManager: Storex,
    pageIds: string[],
    words: string[],
    notesByPage: Map<string, Array<{ url: string }>>,
    /** As the server answered: matches by meaning come closest first */
    fromServer: string[] = [],
): Promise<Map<string, number>> => {
    const dexie = (storageManager.backend as DexieStorageBackend).dexieInstance
    const noteIds = pageIds.flatMap((id) =>
        (notesByPage.get(id) ?? []).map((note) => note.url),
    )
    const [pages, notes] = await Promise.all([
        dexie.table<Page, string>('pages').bulkGet(pageIds),
        dexie.table<Annotation, string>('annotations').bulkGet(noteIds),
    ])
    const noteText = new Map<string, string>()
    for (const note of notes.filter(Boolean)) {
        const text = `${note.comment ?? ''} ${(note as any).body ?? ''}`
        noteText.set(
            note.pageUrl,
            `${noteText.get(note.pageUrl) ?? ''} ${text.toLocaleLowerCase()}`,
        )
    }

    const phrase = words.length > 1 ? words.join(' ') : null
    const serverPosition = new Map(fromServer.map((url, i) => [url, i]))
    const scores = new Map<string, number>()
    pageIds.forEach((id, i) => {
        const page = pages[i]
        const title = page?.fullTitle?.toLocaleLowerCase() ?? ''
        const text = page?.text?.toLocaleLowerCase() ?? ''
        let score = 0
        for (const word of words) {
            if (title.includes(word)) {
                score += 10
            }
            if (id.toLocaleLowerCase().includes(word)) {
                score += 4
            }
            if (noteText.get(id)?.includes(word)) {
                score += 6
            }
            let count = 0
            for (
                let at = text.indexOf(word);
                at >= 0 && count < 20;
                at = text.indexOf(word, at + word.length)
            ) {
                count++
            }
            score += count / 2
        }
        if (
            phrase &&
            [title, text, noteText.get(id)].some((part) =>
                part?.includes(phrase),
            )
        ) {
            score += 15
        }
        // Nothing literal: the server matched it by meaning or a mistyping
        const at = serverPosition.get(id) ?? fromServer.length
        scores.set(id, score || 8 - at / (fromServer.length + 1))
    })
    return scores
}

export const wordsOf = (query: string) =>
    query.toLocaleLowerCase().replace(/["*]/g, ' ').split(/\s+/).filter(Boolean)

/**
 * For results whose words are only in a later copy, or which the latest copy
 * has since lost
 */
export const findCopyMatches = async (
    storageManager: Storex,
    copies: Dexie.Table<PageVersion, string>,
    results: Map<string, { annotations: Array<{ url: string }> }>,
    words: string[],
): Promise<Map<string, CopyMatch>> => {
    const matches = new Map<string, CopyMatch>()
    const ofPages = await copies
        .where('normalizedUrl')
        .anyOf([...results.keys()])
        .toArray()
    if (!ofPages.length || !words.length) {
        return matches
    }
    const dexie = (storageManager.backend as DexieStorageBackend).dexieInstance
    const urls = [...new Set(ofPages.map((copy) => copy.normalizedUrl))]
    const [pages, notes] = await Promise.all([
        dexie.table<Page, string>('pages').bulkGet(urls),
        dexie
            .table<Annotation, string>('annotations')
            .bulkGet(
                urls.flatMap((url) =>
                    (results.get(url)?.annotations ?? []).map((a) => a.url),
                ),
            ),
    ])
    const has = (text: string) => {
        const plain = text.toLocaleLowerCase()
        return words.every((word) => plain.includes(word))
    }

    urls.forEach((url, i) => {
        const newestFirst = ofPages
            .filter((copy) => copy.normalizedUrl === url)
            .sort((a, b) => +b.capturedAt - +a.capturedAt)
        const saved = [
            url,
            pages[i]?.fullTitle,
            pages[i]?.text,
            ...notes
                .filter((note) => note?.pageUrl === url)
                .map((note) => `${note.comment} ${(note as any).body}`),
        ].join(' ')
        const found = (kind: CopyMatch['kind'], copy: PageVersion) =>
            matches.set(url, {
                kind,
                id: copy.id,
                capturedAt: +copy.capturedAt,
                note: copy.changeNote,
            })

        if (!has(saved)) {
            const copy = newestFirst.find((c) => has(`${saved} ${c.text}`))
            if (copy) {
                found('copy', copy)
            }
        } else if (
            has(pages[i]?.text ?? '') &&
            !has(newestFirst[0].text ?? '')
        ) {
            found('removed', newestFirst[0])
        }
    })
    return matches
}
