import type { AgendaItem } from './find-dates'

const pad = (n: number) => String(n).padStart(2, '0')
const localDay = (date: Date) =>
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`
const utc = (date: Date) =>
    date
        .toISOString()
        .replace(/[-:]/g, '')
        .replace(/\.\d+/, '')
const escaped = (text: string) =>
    text.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n')

/** One event as an .ics file, which calendar apps open */
export function calendarFile(item: AgendaItem, now: number): string {
    const start = new Date(item.at)
    return [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Memex//Agenda//EN',
        'BEGIN:VEVENT',
        `UID:${encodeURIComponent(item.url)}-${item.at}@memex`,
        `DTSTAMP:${utc(new Date(now))}`,
        item.hasTime && !item.until
            ? `DTSTART:${utc(start)}`
            : `DTSTART;VALUE=DATE:${localDay(start)}`,
        // An all-day event ends before this day
        ...(item.until
            ? [
                  `DTEND;VALUE=DATE:${localDay(
                      new Date(new Date(item.until).setHours(24)),
                  )}`,
              ]
            : []),
        `SUMMARY:${escaped(item.title)}`,
        `DESCRIPTION:${escaped(item.excerpt)}`,
        'END:VEVENT',
        'END:VCALENDAR',
        '',
    ].join('\r\n')
}
