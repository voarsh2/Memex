import type { AnyConsumptionProgress, ConsumptionSession } from './types'

/** For a completion from before sessions were told apart */
const earlierSessionId = (resourceKey: string) => `earlier:${resourceKey}`

const idOf = (progress: AnyConsumptionProgress) =>
    progress.sessionId ?? earlierSessionId(progress.resourceKey)

/** Written by something which has not heard that a new one was started */
export const isFromEarlierSession = (
    previous: AnyConsumptionProgress | null,
    incoming: AnyConsumptionProgress,
) =>
    !!previous?.sessionStartedAt &&
    !!incoming.sessionId &&
    incoming.sessionId !== previous.sessionId &&
    (incoming.sessionStartedAt ?? 0) < previous.sessionStartedAt

/** Gives a snapshot about to be saved the session it belongs to */
export function inSession<P extends AnyConsumptionProgress>(
    previous: P | null,
    next: P,
    deviceId: string | null,
): P {
    if (next.sessionId) {
        return next
    }
    return {
        ...next,
        sessionId: previous
            ? idOf(previous)
            : `${deviceId ?? 'local'}:${next.updatedAt}:${Math.random()
                  .toString(36)
                  .slice(2, 10)}`,
        // Not known of one which was under way before this was recorded
        sessionStartedAt: previous ? null : next.updatedAt,
        sessionDeviceId: previous ? null : deviceId,
    }
}

/** What to add to the history on saving this, if the end was just reached */
export function finishedSession(
    previous: AnyConsumptionProgress | null,
    next: AnyConsumptionProgress,
): ConsumptionSession | null {
    if (!next.completed || previous?.completed) {
        return null
    }
    return {
        id: idOf(next),
        resourceKey: next.resourceKey,
        kind: next.kind,
        startedAt: next.sessionStartedAt ?? null,
        finishedAt: next.updatedAt,
        deviceId: next.sessionDeviceId ?? null,
    }
}

/** A completion which the history may lack, to keep before starting again */
export function completionToKeep(
    progress: AnyConsumptionProgress,
): ConsumptionSession | null {
    return progress.completed
        ? {
              id: idOf(progress),
              resourceKey: progress.resourceKey,
              kind: progress.kind,
              startedAt: progress.sessionStartedAt ?? null,
              finishedAt: null,
              deviceId: progress.sessionDeviceId ?? null,
          }
        : null
}

/** Read or watch again: from the start, keeping what was finished before */
export function startAgain<P extends AnyConsumptionProgress>(
    progress: P,
    deviceId: string | null,
    now: number,
): P {
    const fresh = inSession(
        null,
        { ...progress, sessionId: undefined, updatedAt: now },
        deviceId,
    )
    const common = { ...fresh, completed: false, restarted: true }
    return fresh.kind === 'video'
        ? { ...common, positionSeconds: 0, furthestSeconds: 0 }
        : {
              ...common,
              positionRatio: 0,
              furthestRatio: 0,
              ...('pageNumber' in fresh &&
                  fresh.pageNumber != null && { pageNumber: 1 }),
          }
}

/** How many times it has been read or watched to the end */
export function completionCount(
    sessions: readonly ConsumptionSession[] | undefined,
    progress: AnyConsumptionProgress | null | undefined,
    resourceKey = progress?.resourceKey,
) {
    const ids = new Set(
        (sessions ?? [])
            .filter((session) => session.resourceKey === resourceKey)
            .map((session) => session.id),
    )
    if (progress?.completed) {
        ids.add(idOf(progress))
    }
    return ids.size
}

/** As said after "Read" or "Watched"; nothing to add to a single time */
export const timesLabel = (count: number) =>
    count > 1 ? ` · ${count} times` : ''

/**
 * For a view of one item. A page deleted while the view is open must not get
 * progress back. One never saved here, as in a Space followed, is recorded as
 * before. Make it when the view opens
 */
export function whilePageKept<T>(
    isKept: () => Promise<boolean>,
    save: (value: T) => Promise<void>,
) {
    const keptAtOpen = isKept()
    keptAtOpen.catch(() => {})
    return async (value: T) => {
        if ((await keptAtOpen) && !(await isKept())) {
            return
        }
        await save(value)
    }
}
