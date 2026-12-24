import moment from 'moment'

export const MINUTE_IN_MS = 1000 * 60
export const HOUR_IN_MS = MINUTE_IN_MS * 60
export const DAY_IN_MS = HOUR_IN_MS * 24
export const WEEK_IN_MS = DAY_IN_MS * 7

export function formatTimestamp(
    timestamp: number,
    format:
        | 'lll'
        | 'HH:mm a ddd'
        | 'HH:mm a D/M/YYYY'
        | 'ddd'
        | 'D/M/YYYY'
        | 'h:mm A - D MMM YYYY'
        | 'MMM Do'
        | 'll'
        | 'LLL'
        | 'DD. MMM YYYY'
        | 'ddd HH:mm a '
        | 'D/M/YYYY HH:mm a '
        | 'MMM DD, YYYY'
        | 'DD. MMM YYYY hh:mm'
        | 'DD. MMM YYYY hh:mma'
        | 'DD MMM YYYY hh:mma',
) {
    return moment(timestamp).format(format)
}

export function diffTimestamp(
    fromTimestamp: number,
    toTimestamp: number,
    unit: 'years' | 'months' | 'days' | 'hours' | 'minutes' | 'seconds',
) {
    return moment(fromTimestamp).diff(toTimestamp, unit)
}

export function formatTimeFromNow(timestamp: number) {
    return moment(timestamp).fromNow()
}

export function normalizeTimestamp(timestamp: Date | number) {
    return typeof timestamp === 'number' ? timestamp : timestamp.getTime()
}

export function formateCalendarTime(
    timestamp: number,
    formats: {
        [Key in 'sameDay' | 'lastDay' | 'lastWeek' | 'sameElse']: string
    },
) {
    return moment(timestamp).calendar(null, formats)
}

export function startOfDay(timestamp: number) {
    return moment(timestamp).startOf('day').valueOf()
}

export function humanizeDuration(miliseconds: number) {
    const getHours = (ms: number) => Math.floor(ms / 3600)
    const getMins = (ms: number) => Math.floor((ms - getHours(ms) * 3600) / 60)
    const getPaddedMins = (ms: number) =>
        getMins(ms) < 10 ? `0${getMins(ms)}` : getMins(ms)
    const timeEstimate = `${getHours(miliseconds)}:${getPaddedMins(
        miliseconds,
    )}`
    return timeEstimate === '0:00'
        ? timeEstimate
        : moment.duration(timeEstimate).humanize()
}
