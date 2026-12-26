/**
 * The files named by downloaded records. Which are still to be fetched is noted
 * in the checkpoint table, so that none is lost to a restart or a failure.
 */
import type Dexie from 'dexie'
import type { EventEmitter } from 'events'
import type StorageManager from '@worldbrain/storex/ts'
import type {
    DownloadClientUpdates,
    PersonalCloudUpdate,
} from '@worldbrain/memex-common/ts/personal-cloud/backend/types'
import type {
    ServerAccess,
    SupabaseAuthService,
} from '@worldbrain/memex-common/ts/sync-server/auth'
import {
    isMissingFile,
    ServerError,
} from '@worldbrain/memex-common/ts/sync-server/client'
import type { ServerRecord } from '@worldbrain/memex-common/ts/sync-server/client'
import { fileUpdate } from './translate'
import { accountKey } from './account'

const LIST_SIZE = 1000
/** How often to look for files which never arrived here */
const CHECK_MS = 24 * 60 * 60 * 1000

/** Rows after a version, a page at a time, until there are no more */
export async function* inPages<T extends { version: number }>(
    after: number,
    size: number,
    fetchPage: (after: number) => Promise<T[]>,
) {
    while (true) {
        const rows = await fetchPage(after)
        yield rows
        if (rows.length < size) {
            return
        }
        after = Number(rows[rows.length - 1].version)
    }
}

export const batchOf = (
    update: PersonalCloudUpdate,
    now: number,
): DownloadClientUpdates => ({
    batch: [update],
    // The engine keeps this as the time it last synced
    lastSeen: now,
})

export class FileDownloads {
    /** Files fetched for changes which the engine is about to apply */
    private fetched = new Map<string, Blob>()

    constructor(
        private deps: {
            auth: SupabaseAuthService
            events: Pick<EventEmitter, 'emit'>
            now: () => number
            checkpoints: () => Dexie.Table
            getStorageManager: () => StorageManager
            getPersistentStorageManager: () => StorageManager
            /** Starts the checkpoint of each file of an account */
            prefix: (access: ServerAccess) => string
        },
    ) {}

    take(path: string): Blob | undefined {
        const file = this.fetched.get(path)
        this.fetched.delete(path)
        return file
    }

    private noted(access: ServerAccess) {
        return this.deps
            .checkpoints()
            .where('consumer')
            .startsWith(this.deps.prefix(access))
    }

    count(access: ServerAccess) {
        return this.noted(access).count()
    }

    async note(
        access: ServerAccess,
        { key, data }: Pick<ServerRecord, 'key' | 'data'>,
    ) {
        await this.deps.checkpoints().put({
            consumer: this.deps.prefix(access) + data.path,
            cursor: 0,
            key: { key, data },
        })
    }

    /**
     * A file can fail to arrive or to be stored while its record does. Looked
     * for once a day, and fetched like any other
     */
    async noteMissing(access: ServerAccess) {
        // Not under the prefix, which lists the files
        const consumer = `checked:${this.deps.prefix(access)}`
        const now = this.deps.now()
        const last = await this.deps.checkpoints().get(consumer)
        if (last && now - last.cursor < CHECK_MS) {
            return
        }
        let found = 0
        const pages = inPages(0, LIST_SIZE, (after) =>
            access.client.files(access.token, after, LIST_SIZE),
        )
        for await (const rows of pages) {
            for (const row of rows) {
                if (await this.isMissing(row.key)) {
                    await this.note(access, row)
                    found++
                }
            }
        }
        await this.deps.checkpoints().put({ consumer, cursor: now })
        if (found) {
            this.deps.events.emit('incomingChangesPending', {
                changeCountDelta: found,
            })
        }
    }

    /** Whether something saved here lacks this file */
    private async isMissing([kind, id]: any[]) {
        // TODO(sync/content-identity): define one stable docContent identity
        // and use it in both file matching and translation. URL + content type
        // is the current compatibility key, not a general identity contract.
        const storage = this.deps.getStorageManager()
        if (kind === 'favIcon') {
            return !(await storage
                .collection('favIcons')
                .countObjects({ hostname: id }))
        }
        // Not for a page which has been deleted here
        return (
            !!(await storage.collection('pages').countObjects({ url: id })) &&
            !(await this.deps
                .getPersistentStorageManager()
                .collection('docContent')
                .countObjects({ normalizedUrl: id, storedContentType: kind }))
        )
    }

    /**
     * Fetched before the change is handed over, so that a failure leaves it
     * noted, to be tried again. False if the file is gone, e.g. with its page
     */
    private async fetch(access: ServerAccess, path: string) {
        try {
            this.fetched.set(
                path,
                await access.client.download(access.token, path),
            )
            return true
        } catch (err) {
            if (isMissingFile(err)) {
                return false
            }
            throw err
        }
    }

    async *download(
        access: ServerAccess,
    ): AsyncIterableIterator<DownloadClientUpdates> {
        let failure: Error
        for (const noted of await this.noted(access).toArray()) {
            const { key, data } = noted.key
            // This can run for longer than a sign-in token lasts
            const current = await this.deps.auth.getAccess()
            if (!current || accountKey(current) !== accountKey(access)) {
                return
            }
            let found: boolean
            try {
                found = await this.fetch(current, data.path)
            } catch (err) {
                if (!(err instanceof ServerError)) {
                    throw err // Offline: what is left stays noted
                }
                failure = err // Stays noted; the others can still arrive
                continue
            }
            const stillCurrent = await this.deps.auth.getAccess()
            if (
                !stillCurrent ||
                accountKey(stillCurrent) !== accountKey(access)
            ) {
                this.fetched.delete(data.path)
                return
            }
            if (found) {
                yield batchOf(fileUpdate({ key, data }), this.deps.now())
            }
            await this.deps.checkpoints().delete(noted.consumer)
            this.deps.events.emit('incomingChangesProcessed', { count: 1 })
        }
        if (failure) {
            throw failure
        }
    }
}
