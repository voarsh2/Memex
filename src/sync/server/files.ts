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
import type { MediaRecordKey } from '@worldbrain/memex-common/ts/sync-server/records'
import type { LocalPdfs } from 'src/pdf/background/local-pdfs'
import { fileUpdate } from './translate'
import { accountKey } from './account'
import { lostFile, LocalPreservationResult } from './local-preservation'

const LIST_SIZE = 1000
const ACCOUNT_CHANGED = 'The sync account changed during preservation'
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
            getPdfs: () => Pick<
                LocalPdfs,
                'find' | 'read' | 'store' | 'skipOld'
            >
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

    /** The access now, if it is still to the same account */
    private async stillSignedIn(access: ServerAccess) {
        const now = await this.deps.auth.getAccess()
        return now && accountKey(now) === accountKey(access) ? now : null
    }

    /** Whether something saved here lacks this file */
    private async isMissing(key: MediaRecordKey) {
        const [kind] = key
        // PDFs are brought back as the retention setting asks
        if (kind === 'pdf') {
            return false
        }
        // TODO(sync/content-identity): define one stable docContent identity
        // and use it in both file matching and translation. URL + content type
        // is the current compatibility key, not a general identity contract.
        // Not for a page which has been deleted here
        if (kind !== 'favIcon' && !(await this.isWanted(key))) {
            return false
        }
        return !(await this.isStoredLocally(key))
    }

    /** Whether its page is still here: a deleted one's file is not missed */
    private async isWanted([kind, id]: MediaRecordKey) {
        const storage = this.deps.getStorageManager()
        const pages = storage.collection('pages')
        if (kind === 'favIcon') {
            return !!(await pages.countObjects({ hostname: id }))
        }
        const urls =
            kind === 'pdf'
                ? (
                      await storage
                          .collection('locators')
                          .findObjects<any>({ location: id })
                  ).map((locator) => locator.normalizedUrl)
                : [id]
        return !!(await pages.countObjects({ url: { $in: urls } }))
    }

    /** Where a file other than a PDF is kept */
    private localRow([kind, id]: MediaRecordKey) {
        return kind === 'favIcon'
            ? {
                  collection: this.deps
                      .getStorageManager()
                      .collection('favIcons'),
                  where: { hostname: id },
                  field: 'favIcon',
              }
            : {
                  collection: this.deps
                      .getPersistentStorageManager()
                      .collection('docContent'),
                  where: { normalizedUrl: id, storedContentType: kind },
                  field: 'content',
              }
    }

    private async isStoredLocally(key: MediaRecordKey) {
        if (key[0] === 'pdf') {
            return !!(await this.deps.getPdfs().find(key[1]))?.content
        }
        const { collection, where, field } = this.localRow(key)
        return (await collection.findObject(where))?.[field] != null
    }

    private async store(key: MediaRecordKey, file: Blob, capturedAt?: number) {
        const [kind, id] = key
        if (kind === 'pdf') {
            await this.deps.getPdfs().store(id, file, capturedAt)
            return
        }
        const { collection, where, field } = this.localRow(key)
        let value: unknown = file
        if (kind !== 'favIcon') {
            const text = await file.text()
            value = kind === 'pdfContent' ? JSON.parse(text) : text
        }
        if (await collection.findObject(where)) {
            await collection.updateObjects(where, { [field]: value })
        } else {
            await collection.createObject({ ...where, [field]: value })
        }
    }

    /** Null if the server no longer has it, e.g. it went with its page */
    private async fetch(
        access: ServerAccess,
        [kind, id]: MediaRecordKey,
        path: string,
    ): Promise<Blob | null> {
        try {
            return kind === 'pdf'
                ? await this.deps.getPdfs().read(id)
                : await access.client.download(access.token, path)
        } catch (err) {
            if (isMissingFile(err)) {
                return null
            }
            throw err
        }
    }

    /**
     * Each is fetched before its change is handed over, so that a failure
     * leaves it noted, to be tried again
     */
    async *download(
        access: ServerAccess,
    ): AsyncIterableIterator<DownloadClientUpdates> {
        let failure: Error
        for (const noted of await this.noted(access).toArray()) {
            const { key, data } = noted.key
            const [kind, id] = key
            // This can run for longer than a sign-in token lasts
            const current = await this.stillSignedIn(access)
            if (!current) {
                return
            }
            const pdf =
                kind === 'pdf' ? await this.deps.getPdfs().find(id) : null
            // A PDF removed to save space stays removed, and one too old to
            // be kept here is not fetched
            const skipped =
                kind === 'pdf' &&
                !pdf &&
                (await this.deps.getPdfs().skipOld(id, data.capturedAt))
            if (!skipped && (!pdf || pdf.content)) {
                let file: Blob | null
                try {
                    file = await this.fetch(current, key, data.path)
                } catch (err) {
                    if (!(err instanceof ServerError)) {
                        throw err // Offline: what is left stays noted
                    }
                    failure = err // Stays noted; the others can still arrive
                    continue
                }
                if (!(await this.stillSignedIn(access))) {
                    return
                }
                if (!file) {
                    if (await this.isWanted(key)) {
                        this.deps.events.emit('fileUnavailable', {
                            key,
                            error: `File ${kind}:${id} is not available on the server`,
                        })
                    }
                } else if (kind === 'pdf') {
                    await this.store(key, file, data.capturedAt)
                } else {
                    this.fetched.set(data.path, file)
                    yield batchOf(fileUpdate({ key, data }), this.deps.now())
                }
            }
            await this.deps.checkpoints().delete(noted.consumer)
            this.deps.events.emit('incomingChangesProcessed', { count: 1 })
        }
        if (failure) {
            throw failure
        }
    }

    /**
     * Brings here every file the server has, before the account is deleted.
     * The check for missing files is daily and only knows of local records,
     * so the server's own list is gone through
     */
    async ensureAllLocal(): Promise<LocalPreservationResult> {
        const result: LocalPreservationResult = {
            failures: [],
            unavailable: [],
        }
        const access = await this.deps.auth.getAccess()
        if (!access) {
            result.failures.push(lostFile('media', 'Not signed in'))
            return result
        }
        const pages = inPages(0, LIST_SIZE, (after) =>
            access.client.files(access.token, after, LIST_SIZE),
        )
        for await (const rows of pages) {
            for (const { key, data } of rows) {
                const assetId = key.join(':')
                try {
                    if (await this.isStoredLocally(key)) {
                        continue
                    }
                    // Throws rather than skips, so that no file goes unreported
                    const current = await this.stillSignedIn(access)
                    if (!current) {
                        throw new Error(ACCOUNT_CHANGED)
                    }
                    const file = await this.fetch(current, key, data.path)
                    if (!file) {
                        if (await this.isWanted(key)) {
                            result.unavailable.push(
                                lostFile(assetId, 'The server file is missing'),
                            )
                        }
                    } else if (await this.stillSignedIn(access)) {
                        await this.store(key, file, data.capturedAt)
                    } else {
                        throw new Error(ACCOUNT_CHANGED)
                    }
                } catch (err) {
                    result.failures.push(lostFile(assetId, err))
                }
            }
        }
        if (!(await this.stillSignedIn(access))) {
            result.failures.push(lostFile('media', ACCOUNT_CHANGED))
        }
        return result
    }
}
