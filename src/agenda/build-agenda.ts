import type { ConsumptionFilter } from '@worldbrain/memex-common/ts/consumption-progress/filter'
import { isUrlAnEventPage } from '@worldbrain/memex-common/ts/unified-search/utils'
import {
    AgendaItem,
    DatedPage,
    findAgendaItems,
    findPageDates,
    lastDay,
    startOfDay,
} from './find-dates'

/*
 * TODO(events/trial): on trial. All it stores is on pages: `dismissedDates`, and
 * `keptDateNotes`, the ids of the notes which Keep made. To remove it: set both
 * to null on every page (which syncs), delete those notes only if their owner
 * wants that, then drop the two fields, src/agenda and its callers. Every other
 * date is worked out each time and stored nowhere
 */

/** One saved page and the days it is about */
export interface AgendaCard {
    pageUrl: string
    /** Every Space it is in, including Inbox, to filter by */
    listIds: number[]
    progress: ConsumptionFilter
    url: string
    title: string
    spaces: string[]
    /** In order. None for an event's page with no date to read */
    dates: AgendaItem[]
}

export interface AgendaPage extends DatedPage {
    pageUrl: string
    spaces: string[]
    listIds: number[]
    progress: ConsumptionFilter
    dismissed: string[]
}

/** As on the calendar, which is the same in every time zone */
const calendarDay = (time: number) => {
    const date = new Date(time)
    return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
        .map((part) => String(part).padStart(2, '0'))
        .join('-')
}

/** What makes two readings of a date the same one */
export const dateKey = ({ at, until }: Pick<AgendaItem, 'at' | 'until'>) =>
    `${calendarDay(at)}:${until ? calendarDay(until) : ''}`

export function buildAgenda(input: {
    notes: Array<{
        url: string
        pageUrl: string
        pageTitle?: string
        body?: string
        comment?: string
        createdWhen: number
    }>
    pages: AgendaPage[]
    locale?: string
    /** Only cards with each of these words, on their page or in their notes */
    query?: string
}): AgendaCard[] {
    const pageOfNote = new Map(
        input.notes.map((note) => [note.url, note.pageUrl]),
    )
    const chosen = new Map<string, AgendaItem[]>()
    for (const item of findAgendaItems(input.notes, input)) {
        const pageUrl = pageOfNote.get(item.url)
        chosen.set(pageUrl, [...(chosen.get(pageUrl) ?? []), item])
    }

    // A date found on a page is only suggested: not once it has been noted,
    // which is how one is kept, or dismissed
    const readable = input.pages.filter((page) => page.readWhen)
    const pageByUrl = new Map(readable.map((page) => [page.url, page]))
    for (const item of findPageDates(readable, input)) {
        const page = pageByUrl.get(item.url)
        const known = chosen.get(page.pageUrl) ?? []
        const key = dateKey(item)
        if (
            !page.dismissed.includes(key) &&
            !known.some((other) => dateKey(other) === key)
        ) {
            chosen.set(page.pageUrl, [...known, item])
        }
    }

    const cards: AgendaCard[] = []
    const pages = new Map(input.pages.map((page) => [page.pageUrl, page]))
    for (const pageUrl of new Set([...chosen.keys(), ...pages.keys()])) {
        const page = pages.get(pageUrl)
        const dates = (chosen.get(pageUrl) ?? []).sort((a, b) => a.at - b.at)
        if (
            !dates.length &&
            (!isUrlAnEventPage(pageUrl) || page?.dismissed.length)
        ) {
            continue
        }
        cards.push({
            pageUrl,
            listIds: page?.listIds ?? [],
            progress: page?.progress ?? 'not-started',
            url: page?.url ?? `https://${pageUrl}`,
            title: page?.title ?? dates[0].title,
            spaces: page?.spaces ?? [],
            dates,
        })
    }

    // Matched here, as the pages' whole text is not sent to the view
    const words = (input.query ?? '').toLowerCase().split(/\s+/).filter(Boolean)
    if (!words.length) {
        return cards
    }
    const written = new Map<string, string[]>()
    for (const note of input.notes) {
        const held = written.get(note.pageUrl) ?? []
        held.push(note.body ?? '', note.comment ?? '')
        written.set(note.pageUrl, held)
    }
    return cards.filter((card) => {
        const text = [
            card.title,
            card.url,
            ...card.spaces,
            ...card.dates.map((date) => date.excerpt),
            pages.get(card.pageUrl)?.text ?? '',
            ...(written.get(card.pageUrl) ?? []),
        ]
            .join(' ')
            .toLowerCase()
        return words.every((word) => text.includes(word))
    })
}

/** The date a card goes by: its next one, or else its last */
export function headline(card: AgendaCard, now: number) {
    const today = startOfDay(now)
    // What has begun is placed by when it ends
    const next = (item: AgendaItem) =>
        item.at >= today ? item.at : lastDay(item)
    const ahead = card.dates
        .filter((item) => lastDay(item) >= today)
        .sort((a, b) => next(a) - next(b))
    return ahead.length
        ? { item: ahead[0], at: next(ahead[0]), ahead: true }
        : {
              item: card.dates[card.dates.length - 1],
              at: Math.max(...card.dates.map(lastDay)),
              ahead: false,
          }
}

export interface AgendaFilters {
    /** Applied by buildAgenda, which has the pages' text */
    query: string
    filterByListIds: number[]
    filterByDomains: string[]
    consumptionFilter?: ConsumptionFilter
    /** Of the events' days, not of when their pages were saved */
    fromWhen?: number
    untilWhen?: number
}

export function filterAgenda(cards: AgendaCard[], filters: AgendaFilters) {
    const { fromWhen, untilWhen } = filters
    const byDate = fromWhen != null || untilWhen != null
    return cards.flatMap((card) => {
        const host = card.pageUrl.split('/')[0]
        const dates = card.dates.filter(
            (date) =>
                (fromWhen == null || lastDay(date) >= startOfDay(fromWhen)) &&
                (untilWhen == null || date.at <= untilWhen),
        )
        const matches =
            filters.filterByListIds.every((id) => card.listIds.includes(id)) &&
            (!filters.filterByDomains.length ||
                filters.filterByDomains.some(
                    (domain) =>
                        host === domain || host.endsWith(`.${domain}`),
                )) &&
            (!filters.consumptionFilter ||
                card.progress === filters.consumptionFilter)
        return matches && (dates.length || !byDate)
            ? [{ ...card, dates }]
            : []
    })
}

/**
 * The reader's own events, and what pages suggest might be. A suggestion gone
 * by is of no use, though a saved event's page is still listed as past
 */
export function sortAgenda(cards: AgendaCard[], now: number) {
    const sorted = (wanted: (item: AgendaItem) => boolean) =>
        cards
            .map((card) => ({ ...card, dates: card.dates.filter(wanted) }))
            .filter((card) => card.dates.length)
            .map((card) => ({ card, ...headline(card, now) }))
            .sort((a, b) => (a.ahead ? a.at - b.at : b.at - a.at))
    const yours = sorted((item) => item.from !== 'page')
    const today = startOfDay(now)
    const over = cards
        .filter(
            (card) =>
                card.dates.length &&
                isUrlAnEventPage(card.pageUrl) &&
                card.dates.every(
                    (item) => item.from === 'page' && lastDay(item) < today,
                ),
        )
        .map((card) => ({ card, ...headline(card, now) }))
    return {
        upcoming: yours.filter(({ ahead }) => ahead).map(({ card }) => card),
        past: [...yours.filter(({ ahead }) => !ahead), ...over]
            .sort((a, b) => b.at - a.at)
            .map(({ card }) => card),
        suggested: sorted(
            (item) => item.from === 'page' && lastDay(item) >= today,
        ).map(({ card }) => card),
        undated: cards.filter((card) => !card.dates.length),
    }
}
