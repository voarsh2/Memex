/** An event's own page on a known site: its host, then its path */
const EVENT_PAGES: [RegExp, RegExp][] = [
    // .com, .com.au, .co.uk, .it and so on
    [/^eventbrite\.(com(\.[a-z]{2})?|co\.[a-z]{2}|[a-z]{2})$/, /^\/e\/./],
    [/^ra\.co$/, /^\/events\/\d/],
    [/^ticketmaster\.[a-z.]+$/, /\/event\/./],
    // An ID is digits, or letters where the event recurs
    [/^meetup\.com$/, /\/events\/(?!(past|calendar|upcoming)\b)[a-z0-9]/i],
    [/^zoom\.us$/, /^\/(j|meetings?\/register|webinar)\/./],
    // Every page but the front one is an event or a calendar of them
    [/^(lu\.ma|luma\.com)$/, /^\/./],
    [/^facebook\.com$/, /^\/events\/./],
]

/** Takes a full or a normalized URL */
export const isUrlAnEventPage = (url: string): boolean => {
    const [, host, path] = url
        .replace(/^[a-z]+:\/\//i, '')
        .match(/^([^/?#]*)([^?#]*)/)!
    // Subdomains are the same site: www, a country, a Zoom account
    const labels = host.toLowerCase().split('.')
    return EVENT_PAGES.some(
        ([site, page]) =>
            labels.some((_, i) => site.test(labels.slice(i).join('.'))) &&
            page.test(path),
    )
}
