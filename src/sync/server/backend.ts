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
import {
    MEDIA_COLLECTION,
    type MediaRecordData,
    type MediaRecordKey,
} from '@worldbrain/memex-common/ts/sync-server/records'
import { accountKey } from './account'
import type { LocalPdfs } from 'src/pdf/background/local-pdfs'
import { hasLocalAccountData, type LocalAccountStorage } from './local-data'

const BATCH_SIZE = 500
const PULL_SIZE = 200
const RETRY_MS = 60 * 1000
/** Postgres, on a statement which ran past its time limit */
const TIMED_OUT = 'statement timeout'
/** Noted when an account is deleted: the next one gets all this device has */
const UPLOAD_ALL = 'upload-all'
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

/** That a file was stored, for other devices to fetch */
export interface MediaFile {
    kind: string
    id: string
    path: string
    capturedAt?: number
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
    private mediaRetry?: ReturnType<typeof setTimeout>
    private retryingMedia?: Promise<void>
    private pushing: Promise<unknown> = Promise.resolve()
    private pushGeneration = 0
    readonly files: FileDownloads
    private translator: RecordTranslator

    constructor(
        private deps: {
            auth: SupabaseAuthService
            store: ServerStateStore
            getStorageManager: () => StorageManager & LocalAccountStorage
            /** Where the contents of pages are kept */
            getPersistentStorageManager: () => StorageManager &
                LocalAccountStorage
            getPdfs: () => Pick<
                LocalPdfs,
                'find' | 'read' | 'store' | 'skipOld'
            >
            listen?: ListenForChanges
            /** Followed lists, or what is new in them, may have changed */
            onFeedChange?: () => void
            /** Page copies may have been added */
            onCopiesChange?: () => void
            /** The sync engine's ID for this device */
            getDeviceId: () => Promise<string | number | null | undefined>
            /** Runs before this device's first upload to a new account */
            beforeFirstUpload?: () => Promise<void>
            /** The server answered: anything else waiting can be sent */
            onPushed?: () => void
            /** Pending local mutations which are not yet in the server log */
            getPendingActions: () => number | Promise<number>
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
            getPdfs: deps.getPdfs,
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

    /** Set once the account has had a first upload from here */
    private uploadMarker(access: ServerAccess) {
        return `uploaded:${accountKey(access)}`
    }

    private pullMarker(access: ServerAccess) {
        return `pull:${accountKey(access)}`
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
        const account = accountKey(access)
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
        const hasData = await hasLocalAccountData({
            storage: this.deps.getStorageManager(),
            persistentStorage: this.deps.getPersistentStorageManager(),
            getPendingActions: this.deps.getPendingActions,
        })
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
            key: { account: accountKey(access), email },
        })
    }

    /**
     * For when the account is deleted: what is on this device then belongs to
     * nobody, and goes in full to whichever account signs in next
     */
    async forgetAccounts() {
        await this.checkpoints.clear()
        // Even one which other devices already sync with
        await this.checkpoints.put({ consumer: UPLOAD_ALL, cursor: 0 })
    }

    /** What is on this device goes to the account now signed in, all of it */
    async addDataToAccount() {
        const access = await this.deps.auth.getAccess()
        if (!access) {
            return
        }
        const account = accountKey(access)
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
        const started = `started:${marker}`
        const prepareFirstUpload = async () => {
            // Only once, or what an interrupted upload sent would go again
            if (await this.checkpoints.get(started)) {
                return
            }
            await this.checkpoints.put({
                consumer: started,
                cursor: 0,
                key: { status: 'in-progress' },
            })
            try {
                await this.deps.beforeFirstUpload?.()
            } catch (err) {
                await this.checkpoints.delete(started)
                throw err
            }
        }
        if (await this.checkpoints.get(UPLOAD_ALL)) {
            await prepareFirstUpload()
            await this.checkpoints.delete(UPLOAD_ALL)
            return true
        }
        const row = await this.checkpoints.get(marker)
        const reset = row && lastSequence < row.cursor
        if (reset) {
            await prepareFirstUpload()
            await this.checkpoints.delete(this.pullMarker(access))
            return true
        }
        // The completion marker may predate a later first-upload attempt (for
        // example after the server was reset). The in-progress marker is the
        // durable recovery truth and must win after a worker restart.
        if (await this.checkpoints.get(started)) {
            return true
        }
        if (row) {
            return false
        }
        // Noted, so that an interrupted first upload is finished. Earlier
        // development builds dropped changes, and noted their first upload as
        // `upload:`: such a device sends everything once more
        if (await this.checkpoints.get(`upload:${accountKey(access)}`)) {
            await prepareFirstUpload()
            return true
        }
        // TODO(sync/first-upload): Do not decide this from the first 1,000
        // history rows. A busy account can have only this device in that
        // prefix and another device later; paginate or add a server summary.
        const rows = await access.client.pull(access.token, 0, 1000)
        if (rows.some((row) => row.device_id !== deviceId)) {
            await this.checkpoints.put({
                consumer: marker,
                cursor: lastSequence,
            })
            return false
        }
        await prepareFirstUpload()
        return true
    }

    async markFirstUploadQueued() {
        const { marker, lastSequence } = await this.connect()
        await this.checkpoints.put({ consumer: marker, cursor: lastSequence })
        // The started marker is only a recovery hint. Once the durable
        // "queued" marker exists, leaving it behind can make a later account
        // hand-off look like a partial upload.
        await this.checkpoints.delete(`started:${marker}`)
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
                await this.retryUnsentMediaRecords()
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
                onListening: () => {
                    this.triggerSyncContinuation()
                    this.deps.onFeedChange?.()
                    this.deps.onCopiesChange?.()
                    // Whatever was cut short while this was away
                    void this.continueSharing()
                },
                onFeedChange: () => this.deps.onFeedChange?.(),
                onCopiesChange: () => this.deps.onCopiesChange?.(),
            }),
        }
    }

    /**
     * The server copies a newly shared space a part at a time. Failing at that
     * holds up no upload: it is asked again after a later one, and on
     * reconnecting
     */
    private async continueSharing(access?: ServerAccess) {
        try {
            access ??= await this.deps.auth.getAccess()
            await access?.client.finishSharing(access.token)
        } catch (err) {
            await this.setError(
                `A shared space is not fully copied yet: ${err.message}`,
            )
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
                    if (row.collection === MEDIA_COLLECTION && !row.deleted) {
                        // Still counted as waiting, until it has been fetched
                        await this.files.note(access, row)
                    } else {
                        // Deleted files leave nothing to apply
                        const update =
                            row.collection !== MEDIA_COLLECTION &&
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
        // All up to here is applied. A server without this keeps its markers
        const applied = await this.pulledVersion(access)
        if (applied) {
            await access.client
                .acknowledge(access.token, deviceId as string, applied)
                .catch((err) =>
                    console.warn('Could not confirm what was synced', err),
                )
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
        return this.serializePush(() => this.pushUpdatesSerial(updates))
    }

    private async pushUpdatesSerial(updates: PersonalCloudUpdatePush[]) {
        let connection: Connection
        const generation = this.pushGeneration
        try {
            // Media notifications can outlive the client instruction which
            // uploaded the file. Do not wait for another page overwrite before
            // trying them again.
            await this.retryUnsentMediaRecordsSerial()
            if (generation !== this.pushGeneration) {
                return { clientInstructions: [] }
            }
            connection = await this.connect()
            if (generation !== this.pushGeneration) {
                return { clientInstructions: [] }
            }
            const { changes, texts } = await this.translator.toServer(updates)
            for (let at = 0; at < changes.length; at += BATCH_SIZE) {
                if (generation !== this.pushGeneration) {
                    return { clientInstructions: [] }
                }
                await this.send(
                    connection,
                    changes.slice(at, at + BATCH_SIZE),
                    connection.lastSequence + at,
                )
            }
            if (generation !== this.pushGeneration) {
                return { clientInstructions: [] }
            }
            await this.removePageFiles(connection, changes)
            if (texts.length) {
                if (generation !== this.pushGeneration) {
                    return { clientInstructions: [] }
                }
                const { client, token } = connection.access
                await client.pushTexts(token, texts)
            }
            await this.setError(undefined)
            await this.continueSharing(connection.access)
            this.deps.onPushed?.()
        } catch (err) {
            // Thrown on, so that the engine keeps the changes and retries
            await this.setError(err.message)
            throw err
        }
        if (generation !== this.pushGeneration) {
            return { clientInstructions: [] }
        }
        return {
            clientInstructions: await this.filesToSend(
                connection.access,
                updates,
            ),
        }
    }

    /**
     * Device sequences are shared by ordinary record pushes and media
     * notifications. Keep every operation which allocates a sequence in the
     * same queue.
     */
    private serializePush<T>(operation: () => Promise<T>): Promise<T> {
        const result = this.pushing.then(operation)
        this.pushing = result.catch(() => {})
        return result
    }

    /** A file which did not go is asked for again with a later page change */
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

    /** Invalidate work which was queued before a different account signed in. */
    invalidatePushes() {
        this.pushGeneration++
        clearTimeout(this.mediaRetry)
        this.mediaRetry = undefined
    }

    private unsentMarker(access: ServerAccess) {
        return `unsent:${accountKey(access)}:`
    }

    private mediaNotificationMarker(access: ServerAccess) {
        return `media-notification:${accountKey(access)}:`
    }

    private async noteUnsentMediaRecord(
        access: ServerAccess | null,
        media: MediaFile,
    ) {
        const current = await this.deps.auth.getAccess()
        if (!access || !current || accountKey(current) !== accountKey(access)) {
            return
        }
        await this.checkpoints.put({
            consumer: `${this.mediaNotificationMarker(access)}${media.kind}:${media.id}`,
            cursor: 0,
            key: media,
        })
        this.scheduleMediaRetry()
    }

    private scheduleMediaRetry() {
        clearTimeout(this.mediaRetry)
        this.mediaRetry = setTimeout(
            () => void this.retryUnsentMediaRecords(),
            RETRY_MS,
        )
    }

    /**
     * Replays durable media-record notifications independently of page
     * overwrites. This matters when storage succeeded but the following
     * notification failed, and for PDFs which have no page-content instruction
     * to naturally cause another push.
     */
    private async retryUnsentMediaRecords() {
        if (this.retryingMedia) {
            return this.retryingMedia
        }
        this.retryingMedia = this.serializePush(() =>
            this.retryUnsentMediaRecordsSerial(),
        ).finally(() => {
            this.retryingMedia = undefined
        })
        return this.retryingMedia
    }

    private async retryUnsentMediaRecordsSerial() {
        const access = await this.deps.auth.getAccess()
        if (!access) {
            return
        }
        const pending = await this.checkpoints
            .where('consumer')
            .startsWith(this.mediaNotificationMarker(access))
            .toArray()
        for (const row of pending) {
            try {
                await this.recordMediaSerial(row.key as MediaFile, access)
            } catch {
                // recordMedia leaves the checkpoint in place and schedules
                // another attempt. Do not prevent later records/downloads.
                return
            }
        }
        clearTimeout(this.mediaRetry)
        this.mediaRetry = undefined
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

    /** Tells other devices that a file was stored. */
    async recordMedia(media: MediaFile, expectedAccess?: ServerAccess) {
        return this.serializePush(() =>
            this.recordMediaSerial(media, expectedAccess),
        )
    }

    private async recordMediaSerial(
        media: MediaFile,
        expectedAccess?: ServerAccess,
    ) {
        const { kind, id, path, capturedAt } = media
        const currentAccess = await this.deps.auth.getAccess()
        try {
            if (
                expectedAccess &&
                (!currentAccess ||
                    accountKey(currentAccess) !== accountKey(expectedAccess))
            ) {
                throw new Error('The sync account changed while storing a file')
            }
            const connection = await this.connect()
            if (
                expectedAccess &&
                accountKey(connection.access) !== accountKey(expectedAccess)
            ) {
                throw new Error('The sync account changed while storing a file')
            }
            await this.send(
                connection,
                [
                    {
                        collection: MEDIA_COLLECTION,
                        key: [kind, id] as MediaRecordKey,
                        operation: 'put',
                        value: { path, capturedAt } as MediaRecordData,
                        changedWhen: this.now(),
                    },
                ],
                connection.lastSequence,
            )
            const access = connection.access
            await this.checkpoints.delete(
                `${this.mediaNotificationMarker(access)}${kind}:${id}`,
            )
        } catch (err) {
            await this.noteUnsentMediaRecord(
                expectedAccess ?? currentAccess,
                media,
            )
            throw err
        }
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
        await client.removePageVersions(token, pages)
        await client.removeFiles(token, paths)
    }

    private async send(
        connection: Connection,
        changes: UnsentChange[],
        after: number,
    ): Promise<void> {
        const { client, token } = connection.access
        let accepted: number
        try {
            accepted = await client.push(token, {
                deviceId: connection.deviceId,
                schemaVersion: this.schemaVersion(),
                changes: changes.map((change, i) => ({
                    ...change,
                    sequence: after + i + 1,
                })),
            })
        } catch (err) {
            // More than the server can save in the time it gives a request,
            // which sending the same again would never get past. Nothing of
            // it was kept, so each half goes with the numbers it would have had
            if (changes.length < 2 || !err.message.includes(TIMED_OUT)) {
                throw err
            }
            const half = Math.ceil(changes.length / 2)
            await this.send(connection, changes.slice(0, half), after)
            await this.send(connection, changes.slice(half), after + half)
            return
        }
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
