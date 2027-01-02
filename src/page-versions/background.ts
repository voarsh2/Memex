import { normalizeUrl } from '@worldbrain/memex-common/ts/url-utils/normalize'
import {
    collectAssets,
    packArchive,
    removeHighlightMarks,
} from '@worldbrain/memex-common/ts/page-versions/archive'
import { blobToDataUrl } from '@worldbrain/memex-common/ts/utils/blob-to-data-url'
import { isMissingFile } from '@worldbrain/memex-common/ts/sync-server/client'
import { quoteText } from '@worldbrain/memex-common/ts/page-versions/find-quote'
import { ARCHIVE_FORMAT } from '@worldbrain/memex-common/ts/page-versions/types'
import { sha256 } from '@worldbrain/memex-common/ts/utils/sha256'
import type PersistentPageStorage from 'src/page-indexing/background/persistent-storage'
import {
    PageCapture,
    PageVersion,
    PageVersionRef,
    PageVersionSettings,
    PageVersionSummary,
    PageVersionsRemoteInterface,
    SavedCopyResult,
} from './types'
import type { SettingStore } from 'src/util/settings'
import type { PageWatch } from 'src/ai-tasks/page-change'
import type { WatchStorage } from 'src/watching/storage'
import {
    lostFile,
    LocalPreservationResult,
} from 'src/sync/server/local-preservation'
import { blobsEqual } from 'src/util/blobs-equal'

/*
 * TODO(watching/frequency): one schedule serves two jobs, deciding whether a
 * change is worth a copy and telling a watcher of it. They may need separating,
 * and neither interval can be chosen by the user. The same ages are repeated in
 * grabber.ts
 */
/** How old the newest copy of a page is before a visit may add another */
const COPY_AGAIN_MS = 7 * 24 * 60 * 60 * 1000
/** A watched page is looked at more often */
const WATCHED_COPY_AGAIN_MS = 24 * 60 * 60 * 1000

/** A save must not wait long for a page which won't answer */
const CAPTURE_MS = 8 * 1000

const warnNotKept = (err: Error) =>
    console.error('Could not keep a copy of the page', err)

/** Spacing and capitals can differ between a selection and page text */
const plain = (text: string) => text.replace(/\s+/g, '').toLowerCase()

/** Where versions are kept besides this device */
export interface PageVersionRemote {
    /** False when nobody is signed in: the version then waits here */
    upload(version: PageVersion): Promise<boolean>
    /** A version's archive */
    download(id: string): Promise<Blob | null>
    /** Newest first. Null when nobody is signed in to ask */
    list(normalizedUrl: string): Promise<PageVersionSummary[] | null>
    texts?(normalizedUrl: string): Promise<{ id: string; text: string }[]>
    /** All there are, without their archives */
    listAll?(): Promise<Omit<PageVersion, 'archive' | 'pending'>[]>
    /** False if it couldn't be asked */
    remove?(id: string): Promise<boolean>
    /** Of all there are. Null when nobody is signed in to ask */
    ids(): Promise<string[] | null>
    byId(ids: string[]): Promise<Omit<PageVersion, 'archive' | 'pending'>[]>
    /** Which of these were deleted from the server, rather than never there */
    deletedIds?(ids: string[]): Promise<string[]>
}

/** The same page with the same text is the same version, on any device */
async function versionId(normalizedUrl: string, textHash: string) {
    const hex = await sha256(`${normalizedUrl}\n${textHash}`)
    return hex.slice(0, 32).replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-')
}

export class PageVersionsBackground {
    /** One version for each load of a page, however many notes are made */
    private loads = new Map<string, Promise<string | undefined>>()
    private uploading: Promise<void> | null = null
    /** Told of a change while already looking */
    /** While what the server holds is being brought back */
    private pulling?: Promise<void>
    private holdingUploads = false
    /** Copies whose files are still being added */
    private keeping = new Set<string>()
    /** Settles when the files of earlier captures have been added */
    archiving: Promise<unknown> = Promise.resolve()

    constructor(
        private deps: {
            storage: PersistentPageStorage
            captureTab: (tabId: number) => Promise<PageCapture>
            /** Changes whenever the tab loads another page */
            getLoadId: (tabId: number) => Promise<string>
            remote?: PageVersionRemote
            settings?: SettingStore<PageVersionSettings>
            /** Whether the user has saved or annotated a page */
            isSaved?: (url: string) => Promise<boolean>
            openViewer?: (hash: string) => Promise<unknown>
            /** Asked before an automatic copy is added to one already kept */
            worthKeeping?: (change: {
                url: string
                title: string
                before: string
                after: string
                watch?: PageWatch
            }) => Promise<{ keep: boolean; note?: string; alert?: boolean }>
            watches?: Pick<
                WatchStorage,
                | 'watchOf'
                | 'getWatch'
                | 'setWatch'
                | 'listUpdates'
                | 'listAgenda'
                | 'dismissDate'
                | 'recordKeptDate'
            >
            /** A watched page has a change to show its reader */
            onAlert?: () => unknown
            /** When each page's newer text was last found not worth keeping */
            passedOver?: {
                at: (normalizedUrl: string) => Promise<number | undefined>
                add: (normalizedUrl: string) => Promise<unknown>
            }
            getFrontTab?: () => Promise<{ id: number; url: string }>
        },
    ) {}

    /** What the rest of the extension may ask for */
    get remoteFunctions(): PageVersionsRemoteInterface {
        const { getPageArchive, openPageVersion, listPageVersions } = this
        const { findPageCopy, deletePageVersion } = this
        return {
            findPageCopy,
            deletePageVersion,
            getPageArchive,
            openPageVersion,
            listPageVersions,
            saveNewCopy: this.saveNewCopy,
            getWatch: this.deps.watches?.getWatch,
            setWatch: this.deps.watches?.setWatch,
            listUpdates: this.deps.watches?.listUpdates,
            listAgenda: this.deps.watches?.listAgenda,
            dismissDate: this.deps.watches?.dismissDate,
            recordKeptDate: this.deps.watches?.recordKeptDate,
        }
    }

    /**
     * The copy which a save or note belongs to. One is taken only if none
     * holds the highlighted text: pages differ in their banners and tips on
     * every visit, which is no reason for another copy. Never throws: a
     * failure must not stop a note from being saved
     */
    async capture(
        tabId: number,
        fullUrl: string,
        highlighted?: string,
    ): Promise<string | undefined> {
        if ((await this.deps.settings?.get('copyOnSave')) === false) {
            return undefined
        }
        try {
            const kept = await this.copyHolding(
                normalizeUrl(fullUrl),
                highlighted,
            )
            if (kept) {
                return kept
            }
        } catch (err) {
            console.error('Could not look for a copy of the page', err)
        }
        // The page may show more than when this load was last looked at
        if (highlighted) {
            this.loads.clear()
        }
        return this.copyTab(tabId, fullUrl)
    }

    private async copyHolding(normalizedUrl: string, highlighted?: string) {
        const wanted = plain(highlighted ?? '')
        if (!wanted) {
            return this.newest(normalizedUrl)
        }
        const copies = await this.deps.storage.getPageVersions(normalizedUrl)
        return copies.find((copy) => plain(copy.text).includes(wanted))?.id
    }

    /**
     * Looking at a saved page keeps its copies up to date: one if it has none,
     * another if its text has changed and the newest is over a week old
     */
    async visited(tabId: number, url: string) {
        try {
            if (!(await this.deps.isSaved?.(url))) {
                return
            }
            const normalizedUrl = normalizeUrl(url)
            const watch = await this.deps.watches?.watchOf(normalizedUrl)
            const again = watch ? WATCHED_COPY_AGAIN_MS : COPY_AGAIN_MS
            const isRecent = (at: number) => Date.now() - at < again
            const local =
                await this.deps.storage.getLatestPageVersion(normalizedUrl)
            if (local && isRecent(+local.capturedAt)) {
                return
            }
            const passed = await this.deps.passedOver?.at(normalizedUrl)
            if (passed && isRecent(passed)) {
                return
            }
            // Another device may have copied it since this one did
            const [newest] = await this.listPageVersions(url)
            const setting = newest ? 'copyWhenChanged' : 'copyOnVisit'
            if (
                (newest && isRecent(newest.capturedAt)) ||
                // Watching a page is asking for its copies
                (!watch && (await this.deps.settings?.get(setting)) === false)
            ) {
                return
            }
            if (local && this.deps.worthKeeping) {
                await this.copyIfWorthIt(tabId, url, local, watch)
            } else {
                await this.copyTab(tabId, url)
            }
        } catch (err) {
            warnNotKept(err)
        }
    }

    /** Looks at the page before deciding whether to add it to its copies */
    private async copyIfWorthIt(
        tabId: number,
        url: string,
        previous: PageVersion,
        watch?: PageWatch | null,
    ) {
        const { storage, worthKeeping, passedOver } = this.deps
        const normalizedUrl = previous.normalizedUrl
        const capture = await this.snapshot(tabId)
        const textHash = await sha256(capture.text)
        const id = await versionId(normalizedUrl, textHash)
        // The same text, or that of an earlier copy, adds nothing
        const { keep, note, alert } = (await storage.getPageVersion(id))
            ? { keep: false, note: undefined, alert: false }
            : await worthKeeping({
                  url,
                  title: capture.title,
                  before: previous.text,
                  after: capture.text,
                  ...(watch && { watch }),
              })
        if (!keep) {
            await passedOver?.add(normalizedUrl)
            return
        }
        await this.add(id, normalizedUrl, url, textHash, capture, {
            note,
            alert,
        })
        if (alert) {
            // Once it is there to be shown
            await this.archiving
            await this.deps.onAlert?.()
        }
    }

    /** Those on this device, and those made on others */
    listPageVersions = async (url: string): Promise<PageVersionSummary[]> => {
        const normalizedUrl = normalizeUrl(url)
        const local = await this.deps.storage.getPageVersions(normalizedUrl)
        let remote: PageVersionSummary[] | null = null
        try {
            remote = (await this.deps.remote?.list(normalizedUrl)) ?? null
        } catch (err) {
            console.warn('Could not ask the server for page copies', err)
        }
        const found = new Map<string, number>()
        for (const version of local) {
            // One which was sent and is no longer there was deleted elsewhere
            if (!remote || version.pending || version.archive) {
                found.set(version.id, +version.capturedAt)
            }
        }
        for (const { id, capturedAt } of remote ?? []) {
            found.set(id, capturedAt)
        }
        return Array.from(found, ([id, capturedAt]) => ({
            id,
            capturedAt,
        })).sort((a, b) => b.capturedAt - a.capturedAt)
    }

    /** The newest copy holding a highlighted passage, given as its HTML */
    findPageCopy = async (args: {
        url: string
        quote: string
    }): Promise<PageVersionSummary | null> => {
        const wanted = plain(quoteText(args.quote))
        if (!wanted) {
            return null
        }
        await this.archiving
        const versions = await this.listPageVersions(args.url)
        const normalizedUrl = normalizeUrl(args.url)
        const texts = new Map<string, string>()
        try {
            for (const { id, text } of (await this.deps.remote?.texts?.(
                normalizedUrl,
            )) ?? []) {
                texts.set(id, text)
            }
        } catch (err) {
            console.warn('Could not ask the server for page copies', err)
        }
        for (const copy of await this.deps.storage.getPageVersions(
            normalizedUrl,
        )) {
            texts.set(copy.id, copy.text)
        }
        return (
            versions.find(({ id }) =>
                plain(texts.get(id) ?? '').includes(wanted),
            ) ?? null
        )
    }

    deletePageVersion = async (id: string): Promise<void> => {
        // Or a copy still being kept or sent would come back
        await this.archiving
        await this.uploading
        await this.pulling
        const local = await this.deps.storage.getPageVersion(id)
        const wasSent = !local || !local.pending
        const asked = await this.deps.remote?.remove?.(id)
        if (wasSent && this.deps.remote && !asked) {
            throw new Error('Sign in to delete this copy from your server')
        }
        await this.deps.storage.deletePageVersion(id)
        // So that the page can be copied again if asked
        this.loads.clear()
    }

    saveNewCopy = async (): Promise<SavedCopyResult | null> => {
        const tab = await this.deps.getFrontTab?.()
        if (!tab) {
            return null
        }
        const before = await this.listPageVersions(tab.url)
        // The page may have changed since it loaded, so look at it again
        this.loads.clear()
        const id = await this.copyTab(tab.id, tab.url)
        if (!id) {
            return null
        }
        // Not saved until its files are in
        await this.archiving
        const kept = await this.deps.storage.getPageVersion(id)
        const earlier = before.find((version) => version.id === id)
        if (!kept && !earlier) {
            return null
        }
        return {
            isNew: !earlier,
            capturedAt: earlier?.capturedAt ?? +kept.capturedAt,
        }
    }

    private async newest(normalizedUrl: string): Promise<string | null> {
        const local =
            await this.deps.storage.getLatestPageVersion(normalizedUrl)
        if (local) {
            return local.id
        }
        const remote = await this.deps.remote?.list(normalizedUrl)
        return remote?.[0]?.id ?? null
    }

    private async copyTab(tabId: number, fullUrl: string) {
        let load: string
        try {
            const normalizedUrl = normalizeUrl(fullUrl)
            load = `${tabId} ${await this.deps.getLoadId(tabId)} ${normalizedUrl}`
            if (!this.loads.has(load)) {
                this.loads.set(load, this.take(tabId, normalizedUrl, fullUrl))
            }
            return await this.loads.get(load)
        } catch (err) {
            // Tried again the next time
            this.loads.delete(load)
            warnNotKept(err)
            return undefined
        }
    }

    private async snapshot(tabId: number) {
        let timer: ReturnType<typeof setTimeout>
        return Promise.race([
            this.deps.captureTab(tabId),
            new Promise<never>((_, reject) => {
                timer = setTimeout(
                    () => reject(new Error('The page did not answer')),
                    CAPTURE_MS,
                )
            }),
        ]).finally(() => clearTimeout(timer))
    }

    private async take(tabId: number, normalizedUrl: string, fullUrl: string) {
        const capture = await this.snapshot(tabId)
        const textHash = await sha256(capture.text)
        const id = await versionId(normalizedUrl, textHash)
        await this.add(id, normalizedUrl, fullUrl, textHash, capture)
        return id
    }

    private async add(
        id: string,
        normalizedUrl: string,
        fullUrl: string,
        textHash: string,
        capture: PageCapture,
        change?: { note?: string; alert?: boolean },
    ) {
        if (
            !this.keeping.has(id) &&
            !(await this.deps.storage.getPageVersion(id))
        ) {
            this.keeping.add(id)
            // The note can be saved now; the files are added meanwhile
            this.archiving = Promise.all([
                this.archiving,
                this.keep(
                    id,
                    normalizedUrl,
                    fullUrl,
                    textHash,
                    capture,
                    change,
                ).finally(() => this.keeping.delete(id)),
            ]).catch(warnNotKept)
        }
    }

    private async keep(
        id: string,
        normalizedUrl: string,
        url: string,
        textHash: string,
        { title, text, tree: serialised }: PageCapture,
        change?: { note?: string; alert?: boolean },
    ) {
        const tree = JSON.parse(serialised)
        const capturedAt = new Date()
        removeHighlightMarks(tree)
        const assets = await collectAssets(tree, url)
        const archive = await packArchive({
            format: ARCHIVE_FORMAT,
            url,
            title,
            capturedAt: capturedAt.getTime(),
            tree,
            assets,
        })
        await this.deps.storage.putPageVersion({
            id,
            normalizedUrl,
            textHash,
            capturedAt,
            title,
            text,
            ...(change?.note && { changeNote: change.note }),
            ...(change?.alert && { alert: true }),
            archive,
            pending: 1,
        })
        // Not waited for: the copy can be opened from here meanwhile
        void this.uploadPending()
    }

    /** Sends what the server lacks; failed uploads remain pending */
    uploadPending(): Promise<void> {
        const { remote, storage } = this.deps
        if (!remote || this.holdingUploads) {
            return Promise.resolve()
        }
        this.uploading ??= (async () => {
            try {
                for (const version of await storage.getPendingPageVersions()) {
                    if (!(await remote.upload(version))) {
                        return
                    }
                    await storage.setPageVersionArchive({
                        id: version.id,
                        pending: 0,
                        archive: version.archive ?? null,
                    })
                }
            } catch (err) {
                console.error('Could not upload a page version', err)
            } finally {
                this.uploading = null
            }
        })()
        return this.uploading
    }

    /**
     * Keeps the text of every copy the server has on this device too, so that
     * search finds what was copied on another one, with their archives back to
     * the cutoff
     */
    pullCopies(options: { archiveSince?: Date } = {}): Promise<void> {
        this.pulling = this.pullOnce(options.archiveSince).catch((err) =>
            console.warn('Could not fetch page copies', err),
        )
        return this.pulling
    }

    private async pullOnce(archiveSince?: Date) {
        const { remote, storage } = this.deps
        // Read first: what was sent by now is in the server's answer
        const here = await storage.getAllPageVersions()
        if (!remote) {
            return
        }
        const ids = await remote.ids()
        if (!ids) return
        const there = new Set(ids)
        // Sent from here or fetched, and since deleted on another device. A
        // server which was reset or restored, or another account, also lacks
        // copies, so only those it recorded as deleted go
        const absent = here
            .filter((c) => !c.pending && !there.has(c.id))
            .map((c) => c.id)
        for (let at = 0; at < absent.length; at += 100) {
            const batch = absent.slice(at, at + 100)
            for (const id of (await remote.deletedIds?.(batch)) ?? []) {
                await storage.deletePageVersion(id)
            }
        }
        const known = new Set(here.map((copy) => copy.id))
        const missing = ids.filter((id) => !known.has(id))
        for (let at = 0; at < missing.length; at += 100) {
            for (const copy of await remote.byId(missing.slice(at, at + 100))) {
                // One may have been taken here in the meantime
                if (!(await storage.getPageVersion(copy.id))) {
                    await storage.putPageVersion({ ...copy, pending: 0 })
                    // Found by another device. Old ones are no longer news
                    if (
                        copy.alert &&
                        Date.now() - +copy.capturedAt < COPY_AGAIN_MS
                    ) {
                        await this.deps.onAlert?.()
                    }
                }
            }
        }
        await this.keepArchives(new Set(ids), archiveSince)
    }

    /**
     * Fetches the archives captured since the cutoff, all without one, and
     * removes older ones which the server is seen to hold
     */
    private async keepArchives(ids: Set<string>, since?: Date) {
        const { remote, storage } = this.deps
        for (const copy of await storage.getAllPageVersions()) {
            if (!ids.has(copy.id)) {
                continue
            }
            const wanted = !since || copy.capturedAt >= since
            try {
                if (wanted && !copy.archive) {
                    await this.ensureArchiveLocal(copy.id)
                } else if (!wanted && copy.archive && !copy.pending) {
                    const served = await remote.download(copy.id)
                    if (served && (await blobsEqual(copy.archive, served))) {
                        await storage.setPageVersionArchive({
                            id: copy.id,
                            pending: copy.pending,
                            archive: null,
                        })
                    }
                }
            } catch (err) {
                console.warn(
                    `Could not fetch or remove page archive ${copy.id}`,
                    err,
                )
            }
        }
    }

    /**
     * Brings back every archive which only the server has, then runs `remove`.
     * Uploads wait meanwhile, or one would be sent there and dropped here. What
     * is brought back is left to be sent to whichever account is next
     */
    async keepServerCopies(
        remove: (result: LocalPreservationResult) => Promise<void>,
    ): Promise<void> {
        const { remote, storage } = this.deps
        // A second call ending would let uploads go while the first still runs
        if (this.holdingUploads) {
            throw new Error('Page copies are already being brought back')
        }
        this.holdingUploads = true
        try {
            await this.archiving
            await this.uploading
            const result: LocalPreservationResult = {
                failures: [],
                unavailable: [],
            }
            for (const version of (await remote?.listAll?.()) ?? []) {
                try {
                    const local = await storage.getPageVersion(version.id)
                    const archive =
                        local?.archive ?? (await remote.download(version.id))
                    if (archive) {
                        await storage.putPageVersion({
                            ...version,
                            archive,
                            pending: 1,
                        })
                    } else {
                        result.unavailable.push(
                            lostFile(
                                version.id,
                                'The server returned no archive',
                            ),
                        )
                    }
                } catch (err) {
                    // Already lost on the server: nothing is left to keep
                    if (isMissingFile(err)) {
                        result.unavailable.push(
                            lostFile(version.id, 'The server file is missing'),
                        )
                    } else {
                        result.failures.push(lostFile(version.id, err))
                    }
                }
            }
            await remove(result)
        } finally {
            this.holdingUploads = false
        }
    }

    openPageVersion = async (args: PageVersionRef & { quote?: string }) => {
        let { id } = args
        // A note's copy may since have been deleted: another may hold its text
        if (id && args.url) {
            await this.archiving
            const versions = await this.listPageVersions(args.url)
            if (!versions.some((version) => version.id === id)) {
                const other = args.quote
                    ? await this.findPageCopy({
                          url: args.url,
                          quote: args.quote,
                      })
                    : null
                id = other?.id
            }
        }
        const params = new URLSearchParams()
        for (const [name, value] of Object.entries({ ...args, id })) {
            if (value) {
                params.set(name, value)
            }
        }
        await this.deps.openViewer?.(params.toString())
    }

    getPageArchive = async (ref: PageVersionRef) => {
        // A note offers its copy before that copy has been stored
        await this.archiving
        const id = ref.id ?? (await this.listPageVersions(ref.url))[0]?.id
        if (!id) {
            return null
        }
        const archive = await this.ensureArchiveLocal(id)
        return archive ? blobToDataUrl(archive) : null
    }

    /** The kept archive, else the server's, which is then kept with its copy */
    private async ensureArchiveLocal(id: string): Promise<Blob | null> {
        const copy = await this.deps.storage.getPageVersion(id)
        if (copy?.archive) {
            return copy.archive
        }
        const fetched = (await this.deps.remote?.download(id)) ?? null
        if (fetched && copy) {
            await this.deps.storage.setPageVersionArchive({
                id,
                pending: copy.pending,
                archive: fetched,
            })
        }
        return fetched
    }
}
