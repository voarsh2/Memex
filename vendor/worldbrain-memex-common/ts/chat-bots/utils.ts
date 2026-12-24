import type { RetroSyncQueueEntry } from './types'

const LINK_REGEX =
    /https?:\/\/(www\.)?[-a-zA-Z0-9@:%._\+~#=]{1,256}\.[a-zA-Z0-9()]{1,6}\b([-a-zA-Z0-9()@:%_\+.~#?!&//=]*)/gi
const PUNCTATION_REGEX = /.+[,\.]$/

export function extractMessageLinks(message: string): string[] {
    return [
        ...new Set(
            (message.match(LINK_REGEX) ?? []).map((match: string) => {
                return PUNCTATION_REGEX.test(match) ? match.slice(0, -1) : match
            }),
        ),
    ]
}

export const createAnnotationFromMessage = (args: {
    service: 'Discord' | 'Slack'
    content: string
    messageLink?: string | null
}) => `Original ${args.service} Message${
    args.messageLink ? ` ([Jump there](${args.messageLink}))` : ''
}:
"${args.content}"`

export const sortQueueEntriesAsc = <T>(
    a: RetroSyncQueueEntry<T>,
    b: RetroSyncQueueEntry<T>,
): number =>
    (a.lastSyncTimestamp ?? a.requestTimestamp) -
    (b.lastSyncTimestamp ?? b.requestTimestamp)
