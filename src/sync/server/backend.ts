/**
 * The user's own Supabase as the backend of the extension's cloud sync. The
 * sync engine captures changes, queues and retries them; this sends them.
 */
import type Dexie from 'dexie'
import type StorageManager from '@worldbrain/storex/ts'
import { NullPersonalCloudBackend } from '@worldbrain/memex-common/ts/personal-cloud/backend/null'
import {
    DownloadClientUpdates,
    PersonalCloudClientInstruction,
    PersonalCloudBackend,
    PersonalCloudUpdate,
    PersonalCloudUpdatePush,
    PersonalCloudUpdateType,
    PersonalCloudClientInstructionType,
} from '@worldbrain/memex-common/ts/personal-cloud/backend/types'
import type { RecordsOnlyBackend } from 'src/personal-cloud/background/types'
import { CHECKPOINT_TABLE } from '../local-change-log/storage'
import type {
    ServerAccess,
    SupabaseAuthService,
} from '@worldbrain/memex-common/ts/sync-server/auth'
import type { ListenForChanges } from '@worldbrain/memex-common/ts/sync-server/live'
import { LocationSchemeType } from '@worldbrain/memex-common/ts/personal-cloud/storage/types'
import { mediaPath } from '@worldbrain/memex-common/ts/sync-server/client'
import type { ServerStateStore } from '@worldbrain/memex-common/ts/sync-server/store'
import type { ServerRecord } from '@worldbrain/memex-common/ts/sync-server/client'
import { CONTENT_TYPES, RecordTranslator } from './translate'
import { batchOf, FileDownloads, inPages } from './files'
import type { UnsentChange } from './translate'

const BATCH_SIZE = 500
const PULL_SIZE = 200
const RETRY_MS = 60 * 1000
/** Records which say that a file was stored */
const MEDIA = ':media'

/** Which files of these pages and sites the engine should be asked to send */
function fileInstructions(pageUrls: Set<string>, hostnames: Set<string>) {
    const instructions: PersonalCloudClientInstruction[] = []
    const ask = (instruction: {
        storage: 'normal' | 'persistent'
        collection: string
        uploadWhere: object
        uploadField: string
        uploadContentType?: string
        changeInfo: { type: string; [key: string]: string }
    }) =>
        instructions.push({
            type: PersonalCloudClientInstructionType.UploadToStorage,
            uploadPath: '',
            uploadAsJson: instruction.changeInfo.type === 'pdfContent',
            ...(instruction as any),
        })
    for (const normalizedUrl of pageUrls) {
        // A page has one or the other; the engine skips what is not there
        for (const type of CONTENT_TYPES) {
            ask({
                storage: 'persistent',
                collection: 'docContent',
                uploadWhere: { normalizedUrl, storedContentType: type },
                uploadField: 'content',
                uploadContentType:
                    type === 'htmlBody' ? 'text/html;charset=UTF-8' : undefined,
                changeInfo: { type, normalizedUrl },
            })
        }
    }
    for (const hostname of hostnames) {
        ask({
            storage: 'normal',
            collection: 'favIcons',
            uploadWhere: { hostname },
            uploadField: 'favIcon',
            changeInfo: { type: 'favIcon', hostname },
        })
    }
    return instructions
}

interface Connection {
    access: ServerAccess
    deviceId: string
    /** The last change sequence the server has from this device */
    lastSequence: number
    /** Where the last change the server has from this device is noted */
    marker: string
}

export class SupabasePersonalCloudBackend
    extends NullPersonalCloudBackend
    implements RecordsOnlyBackend
{
    /** So the engine sends the records changed by space tree operations */
    readonly storesRecordsOnly = true
    private pullWanted = true
    private wake?: () => void
    private live?: { marker: string; stop: () => void }
    private retry?: ReturnType<typeof setTimeout>
    readonly files: FileDownloads
    private translator: RecordTranslator

    constructor(
        private deps: {
            auth: SupabaseAuthService
            store: ServerStateStore
            getStorageManager: () => StorageManager
            /** Where the contents of pages are kept */
            getPersistentStorageManager: () => StorageManager
            listen?: ListenForChanges
            /** The sync engine's ID for this device */
            getDeviceId: () => Promise<string | number | null | undefined>
            /** The server answered: anything else waiting can be sent */
            onPushed?: () => void
            now?: () => number
        },
    ) {
        super()
        this.translator = new RecordTranslator({
            getStorageManager: deps.getStorageManager,
            checkpoints: () => this.checkpoints,
            now: () => this.now(),
        })
        this.files = new FileDownloads({
            auth: deps.auth,
            events: this.events,
            now: () => this.now(),
            checkpoints: () => this.checkpoints,
            getStorageManager: deps.getStorageManager,
            getPersistentStorageManager: deps.getPersistentStorageManager,
            prefix: (access) => `file:${this.pullMarker(access)}:`,
        })
    }

    private now() {
        return this.deps.now?.() ?? Date.now()
    }

    private async deviceId() {
        return String((await this.deps.getDeviceId()) ?? '')
    }

    private get checkpoints() {
        const backend = this.deps.getStorageManager().backend as any
        return (backend.dexieInstance as Dexie).table(CHECKPOINT_TABLE)
    }

    private accountOf(access: ServerAccess) {
        return `${access.client.server.url}:${access.userId}`
    }

    /** Set once the account has had a first upload from here */
    private uploadMarker(access: ServerAccess) {
        return `uploaded:${this.accountOf(access)}`
    }

    private pullMarker(access: ServerAccess) {
        return `pull:${this.accountOf(access)}`
    }

    /**
     * The account this device's data belongs to, if someone else has now
     * signed in. Nothing is sent or fetched until they choose what to do
     */
    async otherAccount(
        current?: ServerAccess,
    ): Promise<{ email?: string } | null> {
        const access = current ?? (await this.deps.auth.getAccess())
        if (!access) {
            return null
        }
        const account = this.accountOf(access)
        const row = await this.checkpoints.get('account')
        if (row?.key.account === account) {
            return null
        }
        // Devices which synced before this was noted: whose data it is can
        // only be in doubt if this account has not had it
        const before =
            row?.key ??
            ((await this.checkpoints.get(this.uploadMarker(access)))
                ? undefined
                : await this.checkpoints
                      .where('consumer')
                      .startsWith('uploaded:')
                      .first())
        const storage = this.deps.getStorageManager()
        const hasData =
            !!(await storage.collection('pages').countObjects({})) ||
            !!(await storage.collection('annotations').countObjects({}))
        if (!before || !hasData) {
            await this.useAccount(access)
            return null
        }
        return { email: before.email }
    }

    private async useAccount(access: ServerAccess) {
        const { email } = (await this.deps.auth.getCurrentUser()) ?? {}
        await this.checkpoints.put({
            consumer: 'account',
            cursor: 0,
            key: { account: this.accountOf(access), email },
        })
    }

    /** What is on this device goes to the account now signed in, all of it */
    async addDataToAccount() {
        const access = await this.deps.auth.getAccess()
        if (!access) {
            return
        }
        const account = this.accountOf(access)
        await this.checkpoints.delete(this.uploadMarker(access))
        await this.checkpoints.put({
            consumer: `upload:${account}`,
            cursor: 0,
        })
        await this.useAccount(access)
        this.triggerSyncContinuation()
    }

    private async connect() {
        const access = await this.deps.auth.getAccess()
        if (!access) {
            throw new Error('Not signed in to a sync server')
        }
        if (await this.otherAccount(access)) {
            throw new Error(
                'Choose what to do with the data on this device (see Settings)',
            )
        }
        const deviceId = await this.deviceId()
        if (!deviceId) {
            throw new Error('This device has no ID yet')
        }
        const lastSequence = await access.client.registerDevice(
            access.token,
            deviceId,
        )
        const marker = this.uploadMarker(access)
        return { access, deviceId, lastSequence, marker }
    }

    /**
     * True when no other device has sent anything, or the server holds less
     * than it once accepted (it was reset or restored). A device joining an
     * account which has records only sends what it queues, as it always did
     */
    async needsFirstUpload(): Promise<boolean> {
        if (
            !(await this.deps.auth.getCurrentUser()) ||
            (await this.otherAccount())
        ) {
            return false
        }
        const { access, deviceId, marker, lastSequence } = await this.connect()
        // Signed in: start listening, and catch up
        this.triggerSyncContinuation()
        const row = await this.checkpoints.get(marker)
        if (row) {
            const reset = lastSequence < row.cursor
            if (reset) {
                await this.checkpoints.delete(this.pullMarker(access))
            }
            return reset
        }
        // Noted, so that an interrupted first upload is finished. Earlier
        // development builds dropped changes, and noted their first upload as
        // `upload:`: such a device sends everything once more
        const started = `started:${marker}`
        if (
            (await this.checkpoints.get(`upload:${this.accountOf(access)}`)) ||
            (await this.checkpoints.get(started))
        ) {
            return true
        }
        const rows = await access.client.pull(access.token, 0, 1000)
        if (rows.some((row) => row.device_id !== deviceId)) {
            await this.checkpoints.put({
                consumer: marker,
                cursor: lastSequence,
            })
            return false
        }
        await this.checkpoints.put({ consumer: started, cursor: 0 })
        return true
    }

    async markFirstUploadQueued() {
        const { marker, lastSequence } = await this.connect()
        await this.checkpoints.put({ consumer: marker, cursor: lastSequence })
    }

    /** The engine calls this to look for changes, e.g. from "sync now" */
    triggerSyncContinuation() {
        this.pullWanted = true
        this.wake?.()
    }

    async *streamUpdates(): AsyncIterableIterator<DownloadClientUpdates> {
        while (true) {
            if (!this.pullWanted) {
                await new Promise<void>((resolve) => (this.wake = resolve))
            }
            this.pullWanted = false
            try {
                const access = await this.deps.auth.getAccess()
                if (!access) {
                    this.stopListening()
                    continue
                }
                if (await this.otherAccount(access)) {
                    continue
                }
                await this.startListening(access)
                yield* this.download(access)
            } catch (err) {
                // Tried again at the next trigger
                console.error('Could not download from the sync server', err)
                await this.setError(err.message)
                clearTimeout(this.retry)
                this.retry = setTimeout(
                    () => this.triggerSyncContinuation(),
                    RETRY_MS,
                )
            }
        }
    }

    stopListening() {
        this.live?.stop()
        this.live = undefined
    }

    /** As the original did: a change on the server starts a download */
    private async startListening(access: ServerAccess) {
        const marker = this.pullMarker(access)
        if (!this.deps.listen || this.live?.marker === marker) {
            return
        }
        this.stopListening()
        this.live = {
            marker,
            stop: this.deps.listen({
                server: access.client.server,
                userId: access.userId,
                getToken: async () =>
                    (await this.deps.auth.getAccess())?.token ?? null,
                onChange: () => this.triggerSyncContinuation(),
                onListening: () => this.triggerSyncContinuation(),
            }),
        }
    }

    /** Shown in Settings. Undefined once all is well again */
    private async setError(error?: string) {
        await this.deps.store.update((state) => ({ ...state, error }))
    }

    countPendingUpdates: PersonalCloudBackend['countPendingUpdates'] =
        async () => {
            const access = await this.deps.auth.getAccess()
            if (!access) {
                return 0
            }
            const records = await access.client.countChanges(
                access.token,
                await this.pulledVersion(access),
                await this.deviceId(),
            )
            return records + (await this.files.count(access))
        }

    private async pulledVersion(access: ServerAccess): Promise<number> {
        const row = await this.checkpoints.get(this.pullMarker(access))
        return row?.cursor ?? 0
    }

    /**
     * One record at a time, so that one which fails costs no others. Records
     * come first and files after them: on a new device there are thousands of
     * files, and nothing to look at until the records are in
     */
    private async *download(
        access: ServerAccess,
    ): AsyncIterableIterator<DownloadClientUpdates> {
        const marker = this.pullMarker(access)
        const deviceId = await this.deviceId()
        let announced = false

        const pages = inPages(
            await this.pulledVersion(access),
            PULL_SIZE,
            (after) => access.client.pull(access.token, after, PULL_SIZE),
        )
        for await (const rows of pages) {
            const texts = await this.fetchTexts(access, rows)
            if (!announced && rows.some((row) => row.device_id !== deviceId)) {
                announced = true
                // The engine counts how many are left, to show progress
                this.events.emit('incomingChangesPending', {
                    changeCountDelta: rows.length,
                })
            }
            for (const row of rows) {
                if (row.device_id !== deviceId) {
                    if (row.collection === MEDIA && !row.deleted) {
                        // Still counted as waiting, until it has been fetched
                        await this.files.note(access, row)
                    } else {
                        // Deleted files leave nothing to apply
                        const update =
                            row.collection !== MEDIA &&
                            (await this.translator.toLocal(row, texts))
                        if (update) {
                            yield batchOf(update, this.now())
                        }
                        // Counted off even if there was nothing to apply
                        this.events.emit('incomingChangesProcessed', {
                            count: 1,
                        })
                    }
                }
                await this.checkpoints.put({
                    consumer: marker,
                    cursor: Number(row.version),
                })
            }
        }
        await this.files.noteMissing(access)
        yield* this.files.download(access)
    }

    private async fetchTexts(access: ServerAccess, rows: ServerRecord[]) {
        const urls = rows
            .filter((row) => row.collection === 'pages' && !row.deleted)
            .map((row) => row.key)
        const found = urls.length
            ? await access.client.pageTexts(access.token, urls)
            : []
        return new Map(found.map((row) => [row.page_url, row.text]))
    }

    pushUpdates: PersonalCloudBackend['pushUpdates'] = async (updates) => {
        let connection: Connection
        try {
            connection = await this.connect()
            const { changes, texts } = await this.translator.toServer(updates)
            for (let at = 0; at < changes.length; at += BATCH_SIZE) {
                await this.send(
                    connection,
                    changes.slice(at, at + BATCH_SIZE),
                    connection.lastSequence + at,
                )
            }
            await this.removePageFiles(connection, changes)
            if (texts.length) {
                const { client, token } = connection.access
                await client.pushTexts(token, texts)
            }
            await this.setError(undefined)
            this.deps.onPushed?.()
        } catch (err) {
            // Thrown on, so that the engine keeps the changes and retries
            await this.setError(err.message)
            throw err
        }
        return {
            clientInstructions: await this.filesToSend(
                connection.access,
                updates,
            ),
        }
    }

    /** A file which did not go is asked for again with the next changes */
    async noteUnsentFile(kind: string, id: string) {
        // Without connecting, as this is most needed while offline
        const access = await this.deps.auth.getAccess()
        if (!access) {
            return
        }
        await this.checkpoints.put({
            consumer: `${this.unsentMarker(access)}${kind}:${id}`,
            cursor: 0,
            key: { kind, id },
        })
    }

    private unsentMarker(access: ServerAccess) {
        return `unsent:${this.accountOf(access)}:`
    }

    /** The files of the pages just sent, and any which did not go before */
    private async filesToSend(
        access: ServerAccess,
        updates: PersonalCloudUpdatePush[],
    ) {
        const pageUrls = new Set<string>()
        const hostnames = new Set<string>()
        for (const update of updates) {
            if (
                update.type === PersonalCloudUpdateType.Overwrite &&
                update.collection === 'pages'
            ) {
                pageUrls.add(update.object.url)
                if (update.object.hostname) {
                    hostnames.add(update.object.hostname)
                }
            }
        }
        const unsent = this.checkpoints
            .where('consumer')
            .startsWith(this.unsentMarker(access))
        for (const { key } of await unsent.toArray()) {
            const sent = key.kind === 'favIcon' ? hostnames : pageUrls
            sent.add(key.id)
        }
        // Taken off the list here; a failure puts them back
        await unsent.delete()
        return fileInstructions(pageUrls, hostnames)
    }

    /** Tells other devices that a file was stored */
    async recordMedia(kind: string, id: string, path: string) {
        const connection = await this.connect()
        await this.send(
            connection,
            [
                {
                    collection: MEDIA,
                    key: [kind, id],
                    operation: 'put',
                    value: { path },
                    changedWhen: this.now(),
                },
            ],
            connection.lastSequence,
        )
    }

    /** A deleted page's content must not stay on the server */
    private async removePageFiles(
        connection: Connection,
        changes: UnsentChange[],
    ) {
        const deletedFrom = (collection: string) =>
            changes.filter(
                (change) =>
                    change.collection === collection &&
                    change.operation === 'delete',
            )
        const pages = deletedFrom('pages').map((change) => change.key as string)
        // A PDF's file is named by its upload, which only its locator knows.
        // Deleting a page deletes its locators first, maybe in an earlier
        // push, so their own deletions name the file (a web address names
        // none). Removing an orphaned page leaves them, so they are read too
        const kept = pages.length
            ? await this.deps
                  .getStorageManager()
                  .collection('locators')
                  .findObjects<any>({ normalizedUrl: { $in: pages } })
            : []
        const uploads: string[] = [
            ...deletedFrom('locators').map(
                (change) => (change.key as string[])[1],
            ),
            ...kept
                .filter(
                    (locator) =>
                        locator.locationScheme ===
                        LocationSchemeType.UploadStorage,
                )
                .map((locator) => locator.location),
        ]
        if (!pages.length && !uploads.length) {
            return
        }
        const { client, token, userId } = connection.access
        const paths = await Promise.all([
            ...pages.flatMap((url) =>
                CONTENT_TYPES.map((kind) => mediaPath(userId, kind, url)),
            ),
            ...uploads.map((upload) => mediaPath(userId, 'pdf', upload)),
        ])
        const versions = await client.removePageVersions(token, pages)
        await client.removeFiles(token, [...paths, ...versions])
    }

    private async send(
        connection: Connection,
        changes: UnsentChange[],
        after: number,
    ) {
        const { client, token } = connection.access
        const accepted = await client.push(token, {
            deviceId: connection.deviceId,
            schemaVersion: this.schemaVersion(),
            changes: changes.map((change, i) => ({
                ...change,
                sequence: after + i + 1,
            })),
        })
        if (await this.checkpoints.get(connection.marker)) {
            await this.checkpoints.put({
                consumer: connection.marker,
                cursor: accepted,
            })
        }
    }

    private schemaVersion() {
        const versions = this.deps
            .getStorageManager()
            .registry.getSchemaHistory()
            .map(({ version }) => version.getTime())
        return new Date(Math.max(...versions)).toISOString().slice(0, 10)
    }
}
