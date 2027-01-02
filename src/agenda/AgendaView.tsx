import React, { useEffect, useRef, useState } from 'react'
import styled from 'styled-components'
import { PrimaryAction } from '@worldbrain/memex-common/ts/common-ui/components/PrimaryAction'
import { AgendaItem, lastDay, startOfDay } from './find-dates'
import {
    AgendaCard,
    AgendaFilters,
    dateKey,
    filterAgenda,
    headline,
    sortAgenda,
} from './build-agenda'
import { calendarFile } from './calendar-file'

const DATES_SHOWN = 4

const download = (item: AgendaItem) => {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(
        new Blob([calendarFile(item, Date.now())], { type: 'text/calendar' }),
    )
    link.download = 'memex-event.ics'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 10000)
}

const dayOf = (at: number, hasTime?: boolean) =>
    new Date(at).toLocaleString(undefined, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        ...(hasTime && { hour: '2-digit', minute: '2-digit' }),
    })

const whenOf = ({ at, until, hasTime }: AgendaItem) => {
    if (!until) {
        return dayOf(at, hasTime)
    }
    return at <= Date.now() && until >= Date.now()
        ? `On until ${dayOf(until)}`
        : `${dayOf(at)} to ${dayOf(until)}`
}

/** Saved pages by the days they are about */
export default function AgendaView(props: {
    filters: AgendaFilters
    listAgenda: (args: {
        locale: string
        query: string
    }) => Promise<AgendaCard[]>
    openNote: (noteId: string) => void
    keep: (card: AgendaCard, item: AgendaItem) => Promise<void>
    dismiss: (args: { pageUrl: string; key: string }) => Promise<void>
}) {
    const [cards, setCards] = useState<AgendaCard[] | null>(null)
    const [failed, setFailed] = useState('')
    const [showPast, setShowPast] = useState(false)
    const [busy, setBusy] = useState(false)

    const asked = useRef(0)
    const load = async () => {
        const call = ++asked.current
        const found = await props.listAgenda({
            locale: navigator.language,
            query: props.filters.query,
        })
        // An earlier search can finish after a later one
        if (call === asked.current) {
            setCards(found)
        }
    }
    const attempt = async (failure: string, task: () => Promise<unknown>) => {
        setFailed('')
        setBusy(true)
        try {
            await task()
        } catch (err) {
            console.error(failure, err)
            setFailed(failure)
        }
        setBusy(false)
    }

    useEffect(() => {
        // Not on every letter typed: each read goes through the library
        const timer = setTimeout(
            () => attempt('Could not read your dates.', load),
            cards ? 300 : 0,
        )
        return () => clearTimeout(timer)
    }, [props.filters.query])

    if (!cards) {
        return failed ? <Hint>{failed}</Hint> : null
    }
    const { upcoming, past, suggested, undated } = sortAgenda(
        filterAgenda(cards, props.filters),
        Date.now(),
    )

    const card = (entry: AgendaCard) => {
        const main = entry.dates.length
            ? headline(entry, Date.now()).item
            : null
        // The date the card goes by is always among them
        const shown = main
            ? [main, ...entry.dates.filter((date) => date !== main)].slice(
                  0,
                  DATES_SHOWN,
              )
            : []
        return (
            <Card key={entry.url} data-testid="agenda-item">
                <When>{main ? whenOf(main) : 'No date'}</When>
                <What>
                    <Title href={entry.url} target="_blank">
                        {entry.title}
                    </Title>
                    {shown.map((date) => (
                        <Line key={`${date.url} ${date.at}`}>
                            <Source
                                // A highlight or note opens at itself
                                disabled={date.from === 'page'}
                                onClick={() => props.openNote(date.url)}
                            >
                                {date !== main && <b>{whenOf(date)} · </b>}
                                {date.from === 'page'
                                    ? 'On the page'
                                    : `Your ${date.from}`}
                                : {date.excerpt}
                            </Source>
                            {date.from === 'page' &&
                                lastDay(date) >= startOfDay(Date.now()) && (
                                <>
                                    <PrimaryAction
                                        size="small"
                                        type="tertiary"
                                        label="Keep"
                                        disabled={busy}
                                        onClick={() =>
                                            attempt(
                                                'Could not keep that date.',
                                                async () => {
                                                    await props.keep(entry, date)
                                                    await load()
                                                },
                                            )
                                        }
                                    />
                                    <PrimaryAction
                                        size="small"
                                        type="tertiary"
                                        label="Dismiss"
                                        disabled={busy}
                                        onClick={() =>
                                            attempt(
                                                'Could not dismiss that date.',
                                                async () => {
                                                    await props.dismiss({
                                                        pageUrl: entry.pageUrl,
                                                        key: dateKey(date),
                                                    })
                                                    await load()
                                                },
                                            )
                                        }
                                    />
                                </>
                            )}
                        </Line>
                    ))}
                    {entry.spaces.length > 0 && (
                        <Spaces>In {entry.spaces.join(', ')}</Spaces>
                    )}
                </What>
                {main && main.from !== 'page' && (
                    <PrimaryAction
                        size="small"
                        type="tertiary"
                        icon="clock"
                        label="Add to calendar"
                        onClick={() => download(main)}
                    />
                )}
            </Card>
        )
    }

    return (
        <Container data-testid="agenda">
            {failed && <Hint>{failed}</Hint>}
            <Heading>Your events</Heading>
            {upcoming.length ? (
                upcoming.map(card)
            ) : (
                <Hint>
                    None coming up. Highlight a date, write one in a note, or
                    keep a suggestion.
                </Hint>
            )}
            {past.length > 0 && (
                <PrimaryAction
                    size="small"
                    type="tertiary"
                    label={`${showPast ? 'Hide' : 'Show'} past (${past.length})`}
                    onClick={() => setShowPast(!showPast)}
                />
            )}
            {showPast && past.map(card)}
            {suggested.length > 0 && (
                <>
                    <Heading>Suggestions from your pages</Heading>
                    {suggested.map(card)}
                </>
            )}
            {undated.length > 0 && (
                <>
                    <Heading>No date found</Heading>
                    {undated.map(card)}
                </>
            )}
        </Container>
    )
}

const Container = styled.div`
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    grid-gap: 8px;
    width: 100%;
    max-width: 800px;
    margin: 0 auto;
    box-sizing: border-box;
    padding: 10px 15px 40px;
`

const Heading = styled.div`
    margin-top: 10px;
    font-size: 14px;
    font-weight: 600;
    color: ${(props) => props.theme.colors.white};
`

const Card = styled.div`
    display: flex;
    flex-shrink: 0;
    align-items: flex-start;
    grid-gap: 12px;
    width: 100%;
    box-sizing: border-box;
    padding: 12px 15px;
    border-radius: 10px;
    background: ${(props) => props.theme.colors.greyScale1};
    border: 1px solid ${(props) => props.theme.colors.greyScale2};
`

const When = styled.div`
    width: 120px;
    flex-shrink: 0;
    font-size: 13px;
    font-weight: 600;
    color: ${(props) => props.theme.colors.prime1};
`

const What = styled.div`
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    grid-gap: 5px;
    flex: 1;
    min-width: 0;
`

const Title = styled.a`
    font-size: 14px;
    font-weight: 600;
    text-decoration: none;
    color: ${(props) => props.theme.colors.white};
`

const Source = styled.button`
    display: block;
    padding: 0;
    border: 0;
    background: none;
    text-align: left;
    font: inherit;
    font-size: 13px;
    line-height: 18px;
    cursor: pointer;
    color: ${(props) => props.theme.colors.greyScale5};

    &:disabled {
        cursor: default;
    }
`

const Line = styled.div`
    display: flex;
    align-items: flex-start;
    grid-gap: 8px;
    width: 100%;

    & > button:first-child {
        flex: 1;
    }
`

const Spaces = styled.div`
    font-size: 12px;
    color: ${(props) => props.theme.colors.greyScale4};
`

const Hint = styled.div`
    font-size: 13px;
    color: ${(props) => props.theme.colors.greyScale5};
`
