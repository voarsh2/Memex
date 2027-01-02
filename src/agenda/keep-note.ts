import { AgendaItem, withoutDates } from './find-dates'

const day = (at: number) =>
    new Date(at).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    })

const time = (at: number) =>
    new Date(at).toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
    })

/**
 * The note which keeps a suggested date: an ordinary one, whose words are read
 * as that date again, and which can be edited or deleted like any other
 */
export function keepNote(item: AgendaItem, title: string) {
    const { at, until, hasTime } = item
    let when = day(at) + (hasTime ? ` at ${time(at)}` : '')
    if (until && day(until) !== day(at)) {
        when += ` to ${day(until)}`
    } else if (until) {
        when += ` to ${time(until)}`
    }
    // A date left in the title would be read as one more event
    const name = withoutDates(title)
    return name ? `${when}: ${name}` : when
}
