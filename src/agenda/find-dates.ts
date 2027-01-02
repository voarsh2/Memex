import * as chrono from 'chrono-node'
import { isUrlAnEventPage } from '@worldbrain/memex-common/ts/unified-search/utils'

/** A highlight or note, as far as dates in it go */
export interface DatedSource {
    url: string
    pageTitle?: string | null
    body?: string | null
    comment?: string | null
    createdWhen: number
}

/** A saved page's text, as far as dates in it go */
export interface DatedPage {
    url: string
    title: string
    text: string
    /** When the text was saved or last read */
    readWhen: number
    /** Asked to be told of it, as of a page listing what is on */
    watched: boolean
}

export interface AgendaItem {
    /** Of the note, or else of the page */
    url: string
    title: string
    /** The words around the date */
    excerpt: string
    at: number
    /** The last day of something which runs over several */
    until?: number
    hasTime: boolean
    from: 'highlight' | 'note' | 'page'
}

/** Not cut out of longer words, as where a menu's options run together */
const standsAlone = (text: string, { index, text: found }) =>
    !/\w/.test(text[index - 1] ?? '') &&
    !/\w/.test(text[index + found.length] ?? '')

/**
 * A month and year with no day before them, as in a menu of months, are taken
 * for days when several follow each other. Blanked, keeping every position
 */
const withoutBareMonths = (text: string) =>
    text.replace(
        /(?<!(?<!\d)\d{1,2}(?:st|nd|rd|th)?\s*(?:of\s+)?)(?<![a-z])(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(?:19|20)\d\d/gi,
        (found) => ' '.repeat(found.length),
    )

/** Enough for a long listing, without reading books through */
const PAGE_TEXT_LIMIT = 50000
const DATES_PER_WATCHED_PAGE = 10

/** "03/04" is April in most places and March in the United States */
const parserFor = (locale?: string) =>
    locale === 'en-US' ? chrono.en : chrono.en.GB

const dayOf = (result: chrono.ParsedResult) => {
    const hasTime = result.start.isCertain('hour')
    const start = result.start.date().getTime()
    const at = hasTime ? start : startOfDay(start)
    const end = result.end && startOfDay(result.end.date().getTime())
    return { at, hasTime, ...(end > startOfDay(at) && { until: end }) }
}

/** When it is over, or begins if that is all there is to it */
export const lastDay = (item: { at: number; until?: number }) => item.until ?? item.at

export const startOfDay = (time: number) => new Date(time).setHours(0, 0, 0, 0)

/** Highlights are kept as HTML */
const wordsOf = (html: string) =>
    html
        .replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&amp;/g, '&')
        .replace(/\s+/g, ' ')
        .trim()

const excerptOf = (text: string, from: number, length: number) => {
    const start = Math.max(0, from - 60)
    const end = Math.min(text.length, from + length + 80)
    return (
        (start ? '…' : '') +
        text.slice(start, end).trim() +
        (end < text.length ? '…' : '')
    )
}

/**
 * A month, a weekday or a date in figures: "90 days" is a length of time, and
 * without its year "24/7" or "1/2" is rarely a date
 */
const WRITTEN_DATE =
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|\b(mon|tues|wednes|thurs|fri|satur|sun)day\b|\d{1,2}\/\d{1,2}\/\d{2,4}|\d{4}-\d\d-\d\d|\d{1,2}\.\d{1,2}\.\d{4}|\btomorrow\b/i

/** The words without the days they name */
export function withoutDates(text: string) {
    // Each reads figures its own way round
    for (const parser of [chrono.en.GB, chrono.en]) {
        for (const result of parser.parse(text).reverse()) {
            if (namesADay(result)) {
                text =
                    text.slice(0, result.index) +
                    text.slice(result.index + result.text.length)
            }
        }
    }
    return text
        .replace(/\(\s*\)/g, '')
        .replace(/\s+/g, ' ')
        .replace(/^[\s,:|–—-]+|[\s,:|–—-]+$/g, '')
}

/** Whether the words name one day, rather than a month, a year or "now" */
const namesADay = ({ start, text }: chrono.ParsedResult) => {
    if (!WRITTEN_DATE.test(text)) {
        return false
    }
    if (start.isCertain('day') && start.isCertain('month')) {
        return true
    }
    // A weekday alone is as often a name ("Black Friday") as a plan
    return (
        /\btomorrow\b/i.test(text) ||
        (start.isCertain('weekday') &&
            (start.isCertain('hour') || /\b(next|this)\b/i.test(text)))
    )
}

/**
 * The days which highlights and notes name and which were still to come when
 * written, so that history and dates of publication are left out
 */
export function findAgendaItems(
    sources: DatedSource[],
    options: { locale?: string } = {},
): AgendaItem[] {
    const parser = parserFor(options.locale)
    const items = new Map<string, AgendaItem>()
    for (const source of sources) {
        const written = new Date(source.createdWhen)
        for (const from of ['highlight', 'note'] as const) {
            const text = wordsOf(
                (from === 'highlight' ? source.body : source.comment) ?? '',
            )
            for (const result of parser.parse(text, written, {
                forwardDate: true,
            })) {
                if (!namesADay(result)) {
                    continue
                }
                const day = dayOf(result)
                if (lastDay(day) < startOfDay(source.createdWhen)) {
                    continue
                }
                const key = `${source.url} ${startOfDay(day.at)}`
                if (
                    items.get(key)?.hasTime ||
                    (items.has(key) && !day.hasTime)
                ) {
                    continue
                }
                items.set(key, {
                    url: source.url,
                    title: source.pageTitle || source.url.split('#')[0],
                    excerpt: excerptOf(text, result.index, result.text.length),
                    from,
                    ...day,
                })
            }
        }
    }
    return [...items.values()].sort((a, b) => a.at - b.at)
}

/** To tell whether a page's text is the one already read, without holding it */
const hashOf = (text: string) => {
    let hash = 0
    for (let i = 0; i < text.length; i++) {
        hash = (Math.imul(hash, 31) + text.charCodeAt(i)) | 0
    }
    return hash
}

/** What was read out of each page, so that it is parsed once per copy */
const pageDates = new Map<string, { key: string; items: AgendaItem[] }>()

function datesOfPage(page: DatedPage, locale?: string): AgendaItem[] {
    const raw = page.text.slice(0, PAGE_TEXT_LIMIT)
    const key = [
        page.readWhen,
        page.watched,
        hashOf(raw),
        page.title,
        locale,
    ].join(' ')
    const held = pageDates.get(page.url)
    if (held?.key === key) {
        return held.items
    }
    const text = wordsOf(raw)
    const read = startOfDay(page.readWhen)
    const eventPage = isUrlAnEventPage(page.url)
    const found = new Map<number, AgendaItem>()
    // Not moved forward a year: a listing's "23 December" seen in January
    // is the one just gone
    const dates = parserFor(locale).parse(
        withoutBareMonths(text),
        new Date(page.readWhen),
    )
    for (const result of dates) {
        // A weekday alone is a page's opening hours
        const day =
            standsAlone(text, result) &&
            WRITTEN_DATE.test(result.text) &&
            result.start.isCertain('day') &&
            result.start.isCertain('month') &&
            dayOf(result)
        // The day it was read is most often the day it was published
        if (!day || startOfDay(lastDay(day)) <= read) {
            continue
        }
        // Logs and listings of files are full of dates too: one which
        // announces something says its year, and spans days unless the page
        // is known to be an event's
        if (
            !page.watched &&
            !((day.until || eventPage) && /\b20\d\d\b/.test(result.text))
        ) {
            continue
        }
        found.set(startOfDay(day.at), {
            url: page.url,
            title: page.title,
            excerpt: excerptOf(text, result.index, result.text.length),
            from: 'page',
            ...day,
        })
        if (!page.watched || found.size >= DATES_PER_WATCHED_PAGE) {
            break
        }
    }
    const items = [...found.values()]
    pageDates.set(page.url, { key, items })
    return items
}

/**
 * A page's text is full of dates, so only what was asked for is taken: from a
 * watched page each day ahead, and from any other only the first period still
 * running or to come, as an exhibition or a festival gives, or on a known
 * event site the first day
 */
export function findPageDates(
    pages: DatedPage[],
    options: { locale?: string } = {},
): AgendaItem[] {
    const items = pages.flatMap((page) => datesOfPage(page, options.locale))
    // A listing and the event's own page name the same days: its own is kept.
    // Compared only with those still held, so that one of them always is
    const kept = new Set(items)
    for (const item of items) {
        const repeated = [...kept].some(
            (other) =>
                other !== item &&
                other.at === item.at &&
                other.until === item.until &&
                item.excerpt.includes(other.title),
        )
        if (repeated) {
            kept.delete(item)
        }
    }
    return [...kept]
}
