import { isFromEarlierSession } from './sessions'
import { VIDEO_COMPLETION_THRESHOLD } from './constants'
import type {
    SessionFields, VideoConsumptionProgress } from './types'
import type { ReadingConsumptionProgress } from './types'
import { normalizeUrl } from '../url-utils/normalize'
import { buildBaseLocatorUrl } from '../page-indexing/utils'
import { PDF_PAGE_URL_PREFIX } from '../page-indexing/constants'

export const youtubeResourceKey = (videoId: string) => `youtube:${videoId}`
export const readingResourceKey = (url: string) =>
    `page:${normalizeUrl(url)}`

/** The same PDF from any address or copy, told apart by its fingerprint */
export const pdfContentUrl = (pdfDocument: {
    fingerprints?: Array<string | null>
    fingerprint?: string
}) =>
    buildBaseLocatorUrl(
        pdfDocument.fingerprints?.[0] ?? pdfDocument.fingerprint!,
        'pdf',
    )

/** "Page 3 of 10" for a PDF, else how far down */
export const readingPosition = (progress: {
    positionRatio: number
    pageNumber?: number | null
    pageCount?: number | null
}) =>
    progress.pageNumber && progress.pageCount
        ? `Page ${progress.pageNumber} of ${progress.pageCount}`
        : `${Math.round(ratio(progress.positionRatio) * 100)}%`

/** What arrives from another device is not checked by its type */
const ratio = (value: number) =>
    Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0
const seconds = (value: number) =>
    Number.isFinite(value) ? Math.max(0, value) : 0

export const formatVideoTime = (seconds: number) => {
    const total = Math.max(0, Math.floor(seconds))
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

export const mergeReadingProgress = (
    previous: ReadingConsumptionProgress | null,
    incoming: ReadingConsumptionProgress,
): ReadingConsumptionProgress => {
    if (isFromEarlierSession(previous, incoming)) {
        return previous!
    }
    // A new session starts from nothing
    if (incoming.sessionId && previous?.sessionId !== incoming.sessionId) {
        previous = previous && { ...previous, completed: false, furthestRatio: 0 }
    }
    const positionRatio = ratio(incoming.positionRatio)
    // A PDF saved from the web is listed under the address it was saved at:
    // reading it elsewhere, by fingerprint only, does not lose that
    const sourceUrl =
        previous && incoming.sourceUrl.includes(PDF_PAGE_URL_PREFIX)
            ? previous.sourceUrl
            : incoming.sourceUrl
    return {
        ...sessionOf(previous, incoming),
        ...incoming,
        sourceUrl,
        // Revisiting an earlier paragraph is not an implicit new read-through
        completed: previous?.completed === true || incoming.completed,
        positionRatio,
        furthestRatio: Math.max(
            ratio(previous?.furthestRatio ?? 0),
            ratio(incoming.furthestRatio),
            positionRatio,
        ),
    }
}

export const isVideoCompleted = (
    positionSeconds: number,
    durationSeconds: number | null,
) =>
    durationSeconds != null &&
    durationSeconds > 0 &&
    positionSeconds >= durationSeconds * VIDEO_COMPLETION_THRESHOLD

/** What a write says nothing of carries over */
const sessionOf = (previous: SessionFields | null, incoming: SessionFields) =>
    previous && (!incoming.sessionId || incoming.sessionId === previous.sessionId)
        ? {
              sessionId: previous.sessionId,
              sessionStartedAt: previous.sessionStartedAt,
              sessionDeviceId: previous.sessionDeviceId,
              restarted: previous.restarted,
          }
        : {}

export const mergeVideoProgress = (
    previous: VideoConsumptionProgress | null,
    incoming: VideoConsumptionProgress,
): VideoConsumptionProgress => {
    if (isFromEarlierSession(previous, incoming)) {
        return previous!
    }
    if (incoming.sessionId && previous?.sessionId !== incoming.sessionId) {
        previous = previous && { ...previous, completed: false, furthestSeconds: 0 }
    }
    return {
        ...sessionOf(previous, incoming),
        ...incoming,
        // Rewinding to hear something again does not make it unwatched
        completed: previous?.completed === true || incoming.completed,
        positionSeconds: seconds(incoming.positionSeconds),
        furthestSeconds: Math.max(
            seconds(previous?.furthestSeconds ?? 0),
            seconds(incoming.furthestSeconds),
            seconds(incoming.positionSeconds),
        ),
        durationSeconds: Number.isFinite(incoming.durationSeconds)
            ? seconds(incoming.durationSeconds!)
            : previous?.durationSeconds ?? null,
    }
}

