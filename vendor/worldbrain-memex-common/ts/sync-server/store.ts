/**
 * The sync server's address, the sign-in to it and the outcome of the last
 * upload, kept in extension storage (which is not itself synced).
 */
import type { ServerAddress, ServerSession } from './client'

export const SERVER_SYNC_STORAGE_KEY = '@Sync-server'

export interface ServerState {
    server?: ServerAddress
    /** Absent when signed out. The password is never stored */
    session?: ServerSession
    /** When last signed out on purpose */
    signedOutAt?: number
    error?: string
}

export interface ServerStateStorage {
    get(key: string): Promise<any>
    set(items: any): Promise<void>
}

export class ServerStateStore {
    private queue: Promise<unknown> = Promise.resolve()

    constructor(private storage: ServerStateStorage) {}

    async load(): Promise<ServerState> {
        const stored = await this.storage.get(SERVER_SYNC_STORAGE_KEY)
        return stored?.[SERVER_SYNC_STORAGE_KEY] ?? {}
    }

    /** Updates run one at a time, so that none of them undoes another */
    update(change: (state: ServerState) => ServerState): Promise<ServerState> {
        const result = this.queue.then(async () => {
            const next = change(await this.load())
            await this.storage.set({ [SERVER_SYNC_STORAGE_KEY]: next })
            return next
        })
        this.queue = result.catch(() => {})
        return result
    }
}
