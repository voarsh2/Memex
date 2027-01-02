import type { ProgressRemote } from './service'
import type { AnyConsumptionProgress } from './types'
import type { ConsumptionSession } from '@worldbrain/memex-common/ts/consumption-progress/types'

/** Test double for the synced adapter; not an application persistence path. */
export function progressTestAdapter(): ProgressRemote {
    const records = new Map<string, AnyConsumptionProgress>()
    const sessions = new Map<string, ConsumptionSession>()
    return {
        getVideo: async ({ resourceKey }) => {
            const value = records.get(resourceKey)
            return value?.kind === 'video' ? value : null
        },
        getReading: async resourceKey => {
            const value = records.get(resourceKey)
            return value?.kind === 'reading' ? value : null
        },
        setVideo: async value => { records.set(value.resourceKey, value) },
        saveReading: async value => { records.set(value.resourceKey, value) },
        delete: async ({ resourceKey }) => { records.delete(resourceKey) },
        deleteReading: async ({ resourceKey }) => { records.delete(resourceKey) },
        list: async () => [...records.values()],
        listSessions: async () => [...sessions.values()],
        addSession: async session => {
            if (!sessions.has(session.id)) sessions.set(session.id, session)
        },
        restart: async value => { records.set(value.resourceKey, value) },
    }
}
