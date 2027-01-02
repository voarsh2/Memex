import { findAgendaItems, findPageDates } from './find-dates'
import {
    buildAgenda,
    dateKey,
    filterAgenda,
    sortAgenda,
} from './build-agenda'
import { keepNote } from './keep-note'
import { calendarFile } from './calendar-file'

// Saturday 2 January 2027
const written = new Date(2027, 0, 2, 12).getTime()
const find = (body: string, comment = '') =>
    findAgendaItems(
        [{ url: 'site.com/page#1', body, comment, createdWhen: written }],
        { locale: 'en-GB' },
    ).map((item) => new Date(item.at))

describe('dates in highlights and notes', () => {
    it.each([
        ['The meetup is on 14 March', new Date(2027, 2, 14)],
        ['Doors open 14 March 2027 at 7pm', new Date(2027, 2, 14, 19)],
        ['Deadline: 03/04/2027', new Date(2027, 3, 3)],
        ['See you next Friday', expect.any(Date)],
        ['Call tomorrow', new Date(2027, 0, 3)],
    ])('finds the day in "%s"', (text, day) => {
        expect(find(text)).toEqual([day])
    })

    it.each([
        'Published 3 March 2019',
        'Things change a lot today',
        'Sales peak on Black Friday',
        'Growth slowed in March',
        'Founded in 2031',
        'We offer 24/7 support',
        'Rated 9/10, add 1/2 a cup',
    ])('leaves out "%s"', (text) => {
        expect(find(text)).toEqual([])
    })

    it('shows the words of a highlight, not its HTML', () => {
        const [item] = findAgendaItems([
            {
                url: 'a.com#1',
                body: '<div>Fish &amp; chips on <b>14 March</b></div>',
                createdWhen: written,
            },
        ])
        expect(item.excerpt).toBe('Fish & chips on 14 March')
    })

    it('reads notes too, once per day, and sorts what is ahead and gone', () => {
        const items = findAgendaItems(
            [
                { url: 'a.com#1', comment: '20 May', createdWhen: written },
                {
                    url: 'b.com#1',
                    body: '5 January, yes 5 January',
                    createdWhen: written,
                },
            ],
            { locale: 'en-GB' },
        )
        expect(items.map((i) => [i.url, i.from])).toEqual([
            ['b.com#1', 'highlight'],
            ['a.com#1', 'note'],
        ])
        expect(calendarFile(items[1], written)).toContain(
            'DTSTART;VALUE=DATE:20270520',
        )
    })

    const page = (text: string, watched: boolean) =>
        findPageDates(
            [{ url: 'u', title: 'T', text, readWhen: written, watched }],
            { locale: 'en-GB' },
        )
    // As dovecotstudios.com words its listing and opening times
    const listing =
        'Costume Couture 18 July 2026 to 17 January 2027 Paid admission. ' +
        'Lunchtime tour 23 January 2027. Open 23 December 10am - 5pm. ' +
        'Weaving talk 5 March 2027'

    it('takes a running exhibition from a saved page', () => {
        const [item, ...rest] = page(listing, false)
        expect(rest).toEqual([])
        expect(new Date(item.until)).toEqual(new Date(2027, 0, 17))
        expect(calendarFile(item, written)).toContain(
            'DTEND;VALUE=DATE:20270118',
        )
    })

    it('takes each day ahead from a watched page', () => {
        expect(page(listing, true).map((i) => new Date(i.at))).toEqual([
            new Date(2026, 6, 18),
            new Date(2027, 0, 23),
            new Date(2027, 2, 5),
        ])
    })

    it('reads no days out of a menu of months run together', () => {
        for (const menu of [
            'August 2027September 2027October 2027 Price',
            'January 2027 February 2027 March 2027 April 2027 Price',
            'Open Mon–Fri: 12-3pm, Sat: 10am–5pm.',
            'Beyond Bayeux: Tapestry Now at Guildhall',
        ]) {
            expect(page(menu, true)).toEqual([])
        }
    })

    it('leaves a listing\'s entry to the event\'s own page', () => {
        const run = '18 July 2026 to 17 January 2027'
        const saved = (url: string, title: string, text: string) => ({
            url,
            title,
            text,
            readWhen: written,
            watched: false,
        })
        const items = findPageDates([
            saved('list', "What's on", `Costume Couture ${run}`),
            saved('own', 'Costume Couture', `Costume Couture ${run}`),
        ])
        expect(items.map((i) => i.url)).toEqual(['own'])
    })

    it('takes no span of days from a log on a saved page', () => {
        expect(
            page('vivek :1 Tue Jan 12 10:26 - 01:52 (3+15:26) vivek', false),
        ).toEqual([])
    })

    it('takes no single day from a page which is only saved', () => {
        expect(page('Published 2 January 2027. Talk 5 March', false)).toEqual(
            [],
        )
    })

    it('reads "14th of March 2027" on a page', () => {
        const [item] = page('The fair is on the 14th of March 2027', true)
        expect(new Date(item.at)).toEqual(new Date(2027, 2, 14))
    })

    it('suggests no figures without a year from a watched page', () => {
        expect(page('Open 24/7, rated 9/10', true)).toEqual([])
    })

    it('takes a single day from a saved page of an event site', () => {
        const [item] = findPageDates(
            [
                {
                    url: 'https://www.eventbrite.com/e/show-1',
                    title: 'Show',
                    text: 'Sat, 14 March 2027, 19:00 - 23:00',
                    readWhen: written,
                    watched: false,
                },
            ],
            { locale: 'en-GB' },
        )
        expect(new Date(item.at)).toEqual(new Date(2027, 2, 14, 19))
    })

    it('lists once an event which is saved twice', () => {
        const copy = (url: string) => ({
            url,
            title: 'Summer Fair',
            text: 'Summer Fair 14 June 2027 to 15 June 2027',
            readWhen: written,
            watched: false,
        })
        expect(findPageDates([copy('a'), copy('a?ref=1')])).toHaveLength(1)
    })

    it('keeps one event from a page with a date in its title', () => {
        const [item] = page('Fair on 14 March 2027', true)
        const comment = keepNote(item, 'Summer Fair - 14 June')
        expect(comment).toBe('14 March 2027: Summer Fair')
        expect(find('', comment)).toEqual([new Date(2027, 2, 14)])
    })

    it('takes no length of time or video timestamp for a date', () => {
        expect(find('History is limited to 90 days')).toEqual([])
        expect(find('01:00 : The story is set in Japan')).toEqual([])
        expect(find('We only keep it for 30 days')).toEqual([])
    })
})

describe('the agenda', () => {
    const saved = (pageUrl: string, text: string) => ({
        pageUrl,
        url: `https://${pageUrl}`,
        title: pageUrl,
        text,
        readWhen: written,
        watched: false,
        spaces: ['exhibit'],
        listIds: [7],
        progress: 'not-started' as const,
        dismissed: [] as string[],
    })

    const note = {
        url: 'b.com#1',
        pageUrl: 'b.com',
        body: '23 October 2026 to 21 March 2027',
        createdWhen: written,
    }
    const build = (pages: ReturnType<typeof saved>[]) =>
        buildAgenda({ locale: 'en-GB', notes: [note], pages })
    const titles = (cards: Array<{ title: string }>) =>
        cards.map((card) => card.title)

    it('keeps your events apart from what pages suggest', () => {
        const { upcoming, suggested, undated } = sortAgenda(
            build([
                saved('a.com', 'Open 18 July 2026 to 17 January 2027'),
                saved('b.com', 'Runs 23 October 2026 to 21 March 2027'),
                saved('old.com', 'Ran 1 June 2026 to 5 June 2026'),
                saved('luma.com/x', 'No day given'),
                saved('c.com', 'Nothing here'),
            ]),
            written,
        )
        expect(titles(upcoming)).toEqual(['b.com'])
        expect(upcoming[0].spaces).toEqual(['exhibit'])
        // What is already noted is not suggested again
        expect(titles(suggested)).toEqual(['a.com'])
        expect(titles(undated)).toEqual(['luma.com/x'])
    })

    it('does not suggest a dismissed date again', () => {
        const page = saved('a.com', 'Open 18 July 2026 to 17 January 2027')
        const [date] = sortAgenda(build([page]), written).suggested[0].dates
        page.dismissed = [dateKey(date)]
        expect(sortAgenda(build([page]), written).suggested).toEqual([])
    })

    it('reads a kept suggestion back as the same date', () => {
        for (const text of [
            'Open 18 July 2026 to 17 January 2027',
            'Talk on 9 January 2027 at 19:00 to 21:00, 1 day only',
            'Talk on 9 January 2027 to 12 January 2027',
        ]) {
            const [item] = findPageDates(
                [
                    {
                        url: 'u',
                        title: 'T',
                        text,
                        readWhen: written,
                        watched: true,
                    },
                ],
                { locale: 'en-GB' },
            )
            const [kept] = findAgendaItems(
                [
                    {
                        url: 'u#1',
                        body: '',
                        comment: keepNote(item, 'T'),
                        createdWhen: written,
                    },
                ],
                { locale: 'en-GB' },
            )
            expect(dateKey(kept)).toBe(dateKey(item))
        }
    })

    it('searches for each word through the page and notes', () => {
        const pages = [
            saved('a.com', 'Open 18 July 2026 to 17 January 2027. Some jazz'),
        ]
        const found = (query: string) =>
            titles(
                buildAgenda({
                    locale: 'en-GB',
                    notes: [{ ...note, comment: 'bring cash' }],
                    pages,
                    query,
                }),
            )
        expect(found('JAZZ open')).toEqual(['a.com'])
        expect(found('cash')).toEqual(['b.com'])
        expect(found('jazz cash')).toEqual([])
    })

    it('lists a saved event page as past once its day has gone', () => {
        const cards = build([
            saved('luma.com/x', 'Talk 9 January 2027'),
            saved('a.com', 'Open 1 January 2027 to 9 January 2027'),
        ])
        const later = new Date(2027, 1, 1).getTime()
        expect(titles(sortAgenda(cards, later).past)).toEqual(['luma.com/x'])
    })

    it('stores a dismissed date as calendar days', () => {
        expect(dateKey({ at: new Date(2027, 0, 9, 19).getTime() })).toBe(
            '2027-01-09:',
        )
    })

    it('applies the dashboard filters', () => {
        const cards = build([
            saved('a.com', 'Open 18 July 2026 to 17 January 2027'),
        ])
        const none = { query: '', filterByListIds: [], filterByDomains: [] }
        const shown = (filters: object) =>
            titles(filterAgenda(cards, { ...none, ...filters }))
        expect(shown({ filterByListIds: [7] })).toEqual(['a.com'])
        expect(shown({ filterByListIds: [8] })).toEqual([])
        expect(shown({ filterByDomains: ['a.com'] })).toEqual(['a.com'])
        expect(shown({ filterByDomains: ['z.com'] })).toEqual([])
        expect(shown({ consumptionFilter: 'completed' })).toEqual([])
        // By the events' days: only the noted one is still on then
        expect(shown({ fromWhen: Date.parse('2027-02-01') })).toEqual(['b.com'])
    })
})
