import type StorageManager from '@worldbrain/storex/ts'
import { normalizeUrl } from '@worldbrain/memex-common/ts/url-utils/normalize'
import type { PageVersion } from 'src/page-versions/types'
import { AgendaCard, buildAgenda } from 'src/agenda/build-agenda'
import { SPECIAL_LIST_IDS } from '@worldbrain/memex-common/ts/storage/modules/lists/constants'
import {
    consumptionState,
    findConsumptionProgress,
} from '@worldbrain/memex-common/ts/consumption-progress/filter'
import type { AnyConsumptionProgress } from '@worldbrain/memex-common/ts/consumption-progress/types'
import {
    CONSUMPTION_PROGRESS_COLLECTION,
    READING_CONSUMPTION_PROGRESS_COLLECTION,
} from '@worldbrain/memex-common/ts/consumption-progress/constants'
import type {
    PageUpdate,
    Watch,
    WatchTarget,
    EffectivePageWatch,
} from './types'

const SHOWN = 100

type Watched = { watch?: Watch | EffectivePageWatch | null }
type PageRecord = {
    url: string
    fullUrl?: string
    fullTitle?: string
    watch?: Watch | null
    dismissedDates?: string[] | null
    keptDateNotes?: string[] | null
}
type ListRecord = {
    id: number
    watch?: Watch | null
}
type ListEntryRecord = { listId: number; pageUrl: string }

function combined(
    records: Array<Watched | undefined>,
): EffectivePageWatch | null {
    const watches = records.map((record) => record?.watch).filter(Boolean)
    if (!watches.length) {
        return null
    }
    const lookFor = watches.flatMap((watch) =>
        (Array.isArray(watch.lookFor) ? watch.lookFor : [watch.lookFor])
            .map((value) => (typeof value === 'string' ? value.trim() : ''))
            .filter(Boolean),
    )
    // A watch with nothing to look for wants every change, whatever others say
    const anyChange =
        !!lookFor.length &&
        watches.some(
            (watch) =>
                ('anyChange' in watch && watch.anyChange) ||
                !watch.lookFor ||
                (typeof watch.lookFor === 'string' && !watch.lookFor.trim()) ||
                (Array.isArray(watch.lookFor) && !watch.lookFor.length),
        )
    return {
        lookFor: Array.from(new Set(lookFor)),
        ...(anyChange && { anyChange }),
    }
}

/**
 * Watches are a field of the page or space itself, and updates are read from
 * what is already kept, so both reach the user's other devices as those do
 */
export class WatchStorage {
    constructor(
        private deps: {
            storageManager: StorageManager
            getCopies: () => Promise<PageVersion[]>
            /** A watch was added or removed here */
            onChange?: () => unknown
        },
    ) {}

    private collection(
        name:
            | 'pages'
            | 'customLists'
            | 'pageListEntries'
            | 'bookmarks'
            | 'annotations'
            | 'consumptionProgress'
            | 'consumptionReadingProgress',
    ) {
        return this.deps.storageManager.collection(name)
    }

    private where(target: WatchTarget) {
        return 'listId' in target
            ? { name: 'customLists' as const, where: { id: target.listId } }
            : {
                  name: 'pages' as const,
                  where: { url: normalizeUrl(target.pageUrl) },
              }
    }

    getWatch = async (target: WatchTarget): Promise<Watch | null> => {
        const { name, where } = this.where(target)
        const [found] = await this.collection(name).findObjects<
            PageRecord | ListRecord
        >(where)
        return found?.watch ?? null
    }

    setWatch = async (args: {
        target: WatchTarget
        watch: Watch | null
    }): Promise<void> => {
        const { name, where } = this.where(args.target)
        const lookFor = args.watch?.lookFor?.trim()
        await this.collection(name).updateObjects(where, {
            // Null rather than gone, or other devices would not hear of it
            watch: args.watch && (lookFor ? { lookFor } : {}),
        })
        await this.deps.onChange?.()
    }

    /** What one page is watched for, or null. Asked on each visit */
    async watchOf(pageUrl: string): Promise<EffectivePageWatch | null> {
        const url = normalizeUrl(pageUrl)
        const entries = await this.collection(
            'pageListEntries',
        ).findObjects<ListEntryRecord>({ pageUrl: url })
        const lists = entries.length
            ? await this.collection('customLists').findObjects<ListRecord>({
                  id: { $in: entries.map((entry) => entry.listId) },
              })
            : []
        const [page] = await this.collection('pages').findObjects<PageRecord>({
            url,
        })
        return combined([page, ...lists])
    }

    /** By URL, each watched page: itself, or through a space it is in */
    async watchedPages(): Promise<Map<string, EffectivePageWatch>> {
        const watched = new Map<string, EffectivePageWatch>()
        const add = (url: string, record: Watched) => {
            const found = watched.get(url)
            watched.set(
                url,
                combined([{ watch: found && { ...found } }, record]),
            )
        }
        const lists = await this.collection(
            'customLists',
        ).findObjects<ListRecord>({})
        const watchedLists = lists.filter((list) => list.watch)
        const entries = watchedLists.length
            ? await this.collection(
                  'pageListEntries',
              ).findObjects<ListEntryRecord>({
                  listId: { $in: watchedLists.map((list) => list.id) },
              })
            : []
        const listById = new Map(watchedLists.map((list) => [list.id, list]))
        for (const entry of entries) {
            const list = listById.get(entry.listId)
            if (!list) continue
            add(entry.pageUrl, list)
        }
        /* Not indexed: there are few pages, and they are read for each round. */
        for (const page of await this.collection(
            'pages',
        ).findObjects<PageRecord>({})) {
            if (page.watch) {
                add(page.url, page)
            }
        }
        return watched
    }

    /** What highlights, notes and pages say is coming */
    listAgenda = async (
        args: { locale?: string; query?: string } = {},
    ): Promise<AgendaCard[]> => {
        const all = <T>(name: Parameters<WatchStorage['collection']>[0]) =>
            this.collection(name).findObjects<T>({})
        const notes = await all<{
            url: string
            pageUrl: string
            pageTitle?: string
            body?: string
            comment?: string
            createdWhen: Date
        }>('annotations')
        const bookmarks = await all<{ url: string; time: number }>('bookmarks')
        const entries = await all<ListEntryRecord & { createdAt: Date }>(
            'pageListEntries',
        )
        const lists = await all<ListRecord & { name: string }>('customLists')
        const watched = await this.watchedPages()
        const copies = new Map<string, PageVersion>()
        for (const copy of await this.deps.getCopies()) {
            const held = copies.get(copy.normalizedUrl)
            if (!held || +copy.capturedAt > +held.capturedAt) {
                copies.set(copy.normalizedUrl, copy)
            }
        }

        const progress = [
            ...(await all<AnyConsumptionProgress>(
                CONSUMPTION_PROGRESS_COLLECTION,
            )),
            ...(await all<AnyConsumptionProgress>(
                READING_CONSUMPTION_PROGRESS_COLLECTION,
            )),
        ]
        const saved = new Map<string, number>()
        const add = (url: string, when: Date | number) =>
            saved.set(url, Math.max(saved.get(url) ?? 0, +when))
        bookmarks.forEach(({ url, time }) => add(url, time))
        entries.forEach(({ pageUrl, createdAt }) => add(pageUrl, createdAt))

        const urls = new Set([
            ...saved.keys(),
            ...watched.keys(),
            ...notes.map((note) => note.pageUrl),
        ])
        const pages = await this.collection('pages').findObjects<
            PageRecord & { text?: string }
        >({ url: { $in: [...urls] } })
        // Inbox and the like are not Spaces the reader made
        const special = new Set<number>(Object.values(SPECIAL_LIST_IDS))
        const listNames = new Map(
            lists
                .filter((list) => !special.has(list.id))
                .map((list) => [list.id, list.name]),
        )

        return buildAgenda({
            ...args,
            notes: notes.map((note) => ({
                ...note,
                createdWhen: +(note.createdWhen ?? 0),
            })),
            pages: pages.map((page) => {
                const copy = copies.get(page.url)
                const listIds = entries
                    .filter((entry) => entry.pageUrl === page.url)
                    .map((entry) => entry.listId)
                const url = page.fullUrl ?? `https://${page.url}`
                return {
                    pageUrl: page.url,
                    listIds,
                    progress: consumptionState(
                        findConsumptionProgress(progress, url),
                    ),
                    dismissed: page.dismissedDates ?? [],
                    url,
                    title: page.fullTitle || page.url,
                    text: copy?.text || page.text || '',
                    readWhen: +(copy?.capturedAt ?? saved.get(page.url) ?? 0),
                    watched: watched.has(page.url),
                    spaces: listIds
                        .map((id) => listNames.get(id))
                        .filter(Boolean),
                }
            }),
        })
    }

    private async addToPage(
        pageUrl: string,
        field: 'dismissedDates' | 'keptDateNotes',
        value: string,
    ) {
        const where = { url: pageUrl }
        const [page] =
            await this.collection('pages').findObjects<PageRecord>(where)
        await this.collection('pages').updateObjects(where, {
            [field]: [...(page?.[field] ?? []), value],
        })
    }

    /** Says a date found on a page is no event, on every device */
    dismissDate = (args: { pageUrl: string; key: string }) =>
        this.addToPage(args.pageUrl, 'dismissedDates', args.key)

    /** So that what Keep made can be told from the reader's other notes */
    recordKeptDate = (args: { pageUrl: string; noteUrl: string }) =>
        this.addToPage(args.pageUrl, 'keptDateNotes', args.noteUrl)

    /** Newest first */
    listUpdates = async (): Promise<PageUpdate[]> => {
        const changed = (await this.deps.getCopies())
            .filter((copy) => copy.changeNote || copy.alert)
            .sort((a, b) => +b.capturedAt - +a.capturedAt)
        const pages = await this.collection('pages').findObjects<PageRecord>({
            url: {
                $in: [...new Set(changed.map((copy) => copy.normalizedUrl))],
            },
        })
        const pageByUrl = new Map(pages.map((page) => [page.url, page]))
        const updates: PageUpdate[] = []
        for (const copy of changed) {
            const page = pageByUrl.get(copy.normalizedUrl)
            if (!page) continue
            updates.push({
                kind: 'page-changed',
                pageUrl: page.url,
                fullUrl: page.fullUrl,
                title: page.fullTitle || copy.title || page.url,
                at: +copy.capturedAt,
                summary: copy.changeNote ?? "The page's text changed",
                ref: copy.id,
                alert: !!copy.alert,
                watched: !!page.watch,
            })
            if (updates.length >= SHOWN) break
        }
        return updates
    }
}
