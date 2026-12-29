/** @jest-environment node */
import {
    admin,
    createUser,
    del,
    finish,
    put,
    release,
    setup,
    shareContinue,
    signIn,
    start,
} from './helpers'
import { createHash, randomBytes, randomUUID } from 'crypto'

beforeAll(start)
afterEach(release)
afterAll(finish)

const SHARED = 200
const PRIVATE = 100
const PROTECTED = 0
const AddOnly = 400
const Commenter = 100

const id = () => randomBytes(16).toString('hex')

/** A person with a list holding a page and a note on it */
async function withList() {
    const owner = await setup()
    const listId = id()
    const noteId = id()
    let sequence = 0
    const save = (collection: string, key: any, value: any) =>
        owner.push([put(++sequence, collection, key, value)])
    const remove = (collection: string, key: any) =>
        owner.push([del(++sequence, collection, key)])

    await save('customLists', 7, { id: 7, name: 'Reading' })
    await save('pages', 'memex.test/a', {
        url: 'memex.test/a',
        fullUrl: 'https://memex.test/a',
        fullTitle: 'A page',
    })
    await save('pageListEntries', [7, 'memex.test/a'], {
        listId: 7,
        pageUrl: 'memex.test/a',
        fullUrl: 'https://memex.test/a',
    })
    const note = 'memex.test/a/#1'
    await save('annotations', note, {
        url: note,
        pageUrl: 'memex.test/a',
        comment: 'first thought',
    })

    const shareList = (more: object = {}) =>
        save('sharedListMetadata', 7, {
            localId: 7,
            remoteId: listId,
            ...more,
        })
    const shareNote = async (privacyLevel = SHARED, more: object = {}) => {
        await save('sharedAnnotationMetadata', note, {
            localId: note,
            remoteId: noteId,
            ...more,
        })
        await save('annotationPrivacyLevels', [note], {
            annotation: note,
            privacyLevel,
        })
    }
    return { owner, listId, noteId, note, save, remove, shareList, shareNote }
}

const getList = async (userId: string | null, listId: string) => {
    const db = await signIn(userId)
    const { rows } = await db.query('select get_shared_list($1) as r', [listId])
    return rows[0].r
}
const getNote = async (userId: string | null, noteId: string) => {
    const db = await signIn(userId)
    const { rows } = await db.query('select get_shared_note($1) as r', [noteId])
    return rows[0].r
}
const getNotes = async (userId: string | null, noteIds: string[]) => {
    const db = await signIn(userId)
    const { rows } = await db.query(
        'select get_shared_notes($1::text[]) as r',
        [noteIds],
    )
    return rows[0].r
}

const addRole = (listId: string, userId: string, role: number) =>
    admin.query(
        'insert into shared_list_roles (list_id, user_id, role_id) values ($1, $2, $3)',
        [listId, userId, role],
    )

const TABLES = [
    'shared_lists',
    'shared_list_roles',
    'shared_list_entries',
    'shared_annotations',
    'shared_annotation_list_entries',
    'conversation_replies',
]

describe('copying what is shared', () => {
    it('loads several shared notes in one call', async () => {
        const { noteId, shareNote } = await withList()
        await shareNote()

        const found = await getNotes(null, [noteId, 'missing'])
        expect(found).toHaveLength(1)
        expect(found[0].note.id).toBe(noteId)
    })

    it('copies nothing until it is shared', async () => {
        const { owner } = await withList()
        for (const table of TABLES) {
            const { rows } = await owner.db.query(`select * from ${table}`)
            expect(rows).toEqual([])
        }
    })

    it('copies a shared list with what it already holds', async () => {
        const { listId, noteId, shareList, shareNote } = await withList()
        await shareList()
        await shareNote()

        const shared = await getList(null, listId)
        expect(shared.list.title).toBe('Reading')
        expect(shared.entries).toMatchObject([
            { normalizedUrl: 'memex.test/a', title: 'A page' },
        ])
        expect(shared.notes).toMatchObject([
            { id: noteId, comment: 'first thought', replyCount: 0 },
        ])
    })

    it('gives the same result when the note is shared before the list', async () => {
        const { listId, noteId, shareList, shareNote } = await withList()
        await shareNote()
        await shareList()

        const shared = await getList(null, listId)
        expect(shared.notes.map((n) => n.id)).toEqual([noteId])
    })

    it('follows later edits and removals', async () => {
        const { listId, note, save, remove, shareList, shareNote } =
            await withList()
        await shareList()
        await shareNote()

        await save('customLists', 7, { id: 7, name: 'Renamed' })
        await save('annotations', note, {
            url: note,
            pageUrl: 'memex.test/a',
            comment: 'second thought',
        })
        let shared = await getList(null, listId)
        expect(shared.list.title).toBe('Renamed')
        expect(shared.notes[0].comment).toBe('second thought')

        await remove('pageListEntries', [7, 'memex.test/a'])
        shared = await getList(null, listId)
        expect(shared.entries).toEqual([])
        expect(shared.notes).toEqual([])

        await remove('sharedListMetadata', 7)
        expect(await getList(null, listId)).toBeNull()
    })

    it('never copies a private note, and withdraws one made private', async () => {
        const { owner, listId, noteId, shareList, shareNote } = await withList()
        await shareList()
        await shareNote(PRIVATE)
        expect(await getNote(null, noteId)).toBeNull()

        await shareNote(SHARED)
        expect((await getNote(null, noteId)).note.id).toBe(noteId)

        await shareNote(PRIVATE)
        expect(await getNote(null, noteId)).toBeNull()
        expect((await getList(null, listId)).notes).toEqual([])
        const { rows } = await owner.db.query(
            'select * from shared_annotations',
        )
        expect(rows).toEqual([])
    })

    it('puts a protected note only in the lists it was put in', async () => {
        const { listId, noteId, note, save, shareList, shareNote } =
            await withList()
        await shareList()
        await shareNote(PROTECTED)
        expect(await getNote(null, noteId)).toBeNull()

        await save('annotListEntries', [7, note], { listId: 7, url: note })
        expect((await getList(null, listId)).notes.map((n) => n.id)).toEqual([
            noteId,
        ])
    })

    it('shares a single note by link, outside any list', async () => {
        const { noteId, shareNote } = await withList()
        await shareNote()
        expect((await getNote(null, noteId)).note.comment).toBe('first thought')
    })

    it('does not let someone take over a shared ID', async () => {
        const first = await withList()
        await first.shareList()
        const second = await withList()
        await second.save('sharedListMetadata', 7, {
            localId: 7,
            remoteId: first.listId,
        })
        const shared = await getList(null, first.listId)
        expect(shared.list.creator).toBe(first.owner.userId)
    })
})

describe('copying a large space part by part', () => {
    // Or the scheduled job copies parts while a test counts them
    const scheduled = (active: boolean) =>
        admin.query(
            `select cron.alter_job(jobid, active := $1) from cron.job
                where jobname = 'finish-sharing'`,
            [active],
        )
    beforeAll(() => scheduled(false))
    afterAll(() => scheduled(true))

    /** 600 pages with 120 shared notes, shared but not yet copied */
    async function shareLarge() {
        const owner = await setup()
        const listId = id()
        let sequence = 0
        const save = (changes: [string, any, any][]) =>
            owner.push(
                changes.map(([collection, key, value]) =>
                    put(++sequence, collection, key, value),
                ),
                undefined,
                false,
            )
        const url = (i: number) => `memex.test/${i}`
        const range = (n: number) => Array.from({ length: n }, (_, i) => i)

        await save([['customLists', 7, { id: 7, name: 'Large' }]])
        await save(
            range(600).map((i) => [
                'pageListEntries',
                [7, url(i)],
                { listId: 7, pageUrl: url(i), fullUrl: `https://${url(i)}` },
            ]),
        )
        await save(
            range(120).flatMap((i): [string, any, any][] => {
                const note = `${url(i)}/#1`
                return [
                    [
                        'annotations',
                        note,
                        { url: note, pageUrl: url(i), comment: 'a note' },
                    ],
                    [
                        'sharedAnnotationMetadata',
                        note,
                        { localId: note, remoteId: id() },
                    ],
                    [
                        'annotationPrivacyLevels',
                        [note],
                        { annotation: note, privacyLevel: SHARED },
                    ],
                ]
            }),
        )
        await save([
            ['sharedListMetadata', 7, { localId: 7, remoteId: listId }],
        ])

        const copied = async (table: string) => {
            const { rows } = await admin.query(
                `select count(*)::int as n from ${table} where list_id = $1`,
                [listId],
            )
            return rows[0].n
        }
        return { owner, url, copied, sequence: () => sequence }
    }

    it('copies a part for each request, until all is there', async () => {
        const { owner, copied } = await shareLarge()
        expect(await copied('shared_list_entries')).toBe(0)

        expect(await shareContinue(owner.db)).toBe(120)
        expect(await copied('shared_list_entries')).toBe(500)

        expect(await shareContinue(owner.db)).toBe(0)
        expect(await copied('shared_list_entries')).toBe(600)
        expect(await copied('shared_annotation_list_entries')).toBe(120)
    })

    it('is finished by the server where nobody asks', async () => {
        const { copied } = await shareLarge()

        await admin.query('call finish_sharing()')

        expect(await copied('shared_list_entries')).toBe(600)
        expect(await copied('shared_annotation_list_entries')).toBe(120)
    })

    it('leaves out what is removed or unshared meanwhile', async () => {
        const { owner, url, copied, sequence } = await shareLarge()
        await shareContinue(owner.db, 100)
        const { rows } = await admin.query(
            `select url from share_backlog
                where user_id = $1 and kind = 'page' limit 1`,
            [owner.userId],
        )
        const waiting = rows[0].url
        await owner.push(
            [del(sequence() + 1, 'pageListEntries', [7, waiting])],
            undefined,
            false,
        )
        while ((await shareContinue(owner.db, 500)) > 0) {}
        expect(await copied('shared_list_entries')).toBe(599)

        await owner.push(
            [del(sequence() + 2, 'sharedListMetadata', 7)],
            undefined,
            false,
        )
        expect(await copied('shared_list_entries')).toBe(0)
        expect(await shareContinue(owner.db)).toBe(0)
    })
})

describe('who can read and write', () => {
    it('hides a private list from all but its owner and members', async () => {
        const { owner, listId, shareList } = await withList()
        await shareList({ private: true })
        const stranger = await createUser()
        const member = await createUser()
        await addRole(listId, member, Commenter)

        expect(await getList(null, listId)).toBeNull()
        expect(await getList(stranger, listId)).toBeNull()
        expect((await getList(member, listId)).list.id).toBe(listId)
        expect((await getList(owner.userId, listId)).list.id).toBe(listId)
    })

    it('does not let tables be listed or written', async () => {
        const { listId, noteId, shareList, shareNote } = await withList()
        await shareList()
        await shareNote()
        const stranger = await signIn(await createUser())
        const anon = await signIn(null)

        for (const table of TABLES) {
            expect(
                (await stranger.query(`select * from ${table}`)).rows,
            ).toEqual([])
            await expect(anon.query(`select * from ${table}`)).rejects.toThrow(
                'permission denied',
            )
            await expect(
                stranger.query(`delete from ${table}`),
            ).rejects.toThrow('permission denied')
        }
        await expect(
            stranger.query('select record_data($1, $2, $3)', [
                listId,
                noteId,
                '1',
            ]),
        ).rejects.toThrow('permission denied')
        await expect(
            anon.query('select add_reply($1, $2)', [noteId, 'hello']),
        ).rejects.toThrow('permission denied')
    })

    it('keeps replies, which only their author can change', async () => {
        const { owner, listId, noteId, shareList, shareNote } = await withList()
        await shareList()
        await shareNote()
        const friend = await signIn(await createUser())

        const { rows } = await friend.query(
            'select add_reply($1, $2, $3) as id',
            [noteId, 'I agree', listId],
        )
        const replyId = rows[0].id
        expect((await getList(null, listId)).notes[0].replyCount).toBe(1)
        expect((await getNote(null, noteId)).replies).toMatchObject([
            { content: 'I agree' },
        ])

        for (const call of [
            `select edit_reply('${replyId}', 'changed')`,
            `select delete_reply('${replyId}')`,
        ]) {
            await expect(owner.db.query(call)).rejects.toThrow('not found')
        }
        await friend.query('select edit_reply($1, $2)', [replyId, 'I do agree'])
        expect((await getNote(null, noteId)).replies[0].content).toBe(
            'I do agree',
        )

        // Unsharing hides the conversation without losing it
        await shareNote(PRIVATE)
        expect(await getNote(null, noteId)).toBeNull()
        await shareNote(SHARED)
        expect((await getNote(null, noteId)).replies).toHaveLength(1)

        await friend.query('select delete_reply($1)', [replyId])
        expect((await getNote(null, noteId)).replies).toEqual([])
    })

    it("keeps replies on a private list's note from outsiders", async () => {
        const { listId, noteId, shareList, shareNote } = await withList()
        await shareList({ private: true })
        await shareNote()
        const member = await createUser()
        await addRole(listId, member, Commenter)
        const stranger = await signIn(await createUser())

        await expect(
            stranger.query('select add_reply($1, $2, $3)', [
                noteId,
                'let me in',
                listId,
            ]),
        ).rejects.toThrow('not found')
        await (
            await signIn(member)
        ).query('select add_reply($1, $2, $3)', [noteId, 'between us', listId])
        expect((await getNote(null, noteId)).replies).toEqual([])
        expect((await getNote(member, noteId)).replies).toHaveLength(1)
    })

    it('keeps replies on a private note, which join it when shared', async () => {
        const { owner, noteId, note, shareNote } = await withList()
        await owner.db.query('select add_own_reply($1, $2)', [
            note,
            'to myself',
        ])
        expect(await getNote(null, noteId)).toBeNull()
        const mine = 'select content from conversation_replies'
        expect((await owner.db.query(mine)).rows).toEqual([
            { content: 'to myself' },
        ])
        const stranger = await signIn(await createUser())
        expect((await stranger.query(mine)).rows).toEqual([])
        await expect(
            stranger.query('select add_own_reply($1, $2)', [note, 'hello']),
        ).rejects.toThrow('not found')

        await shareNote()
        expect((await getNote(null, noteId)).replies).toMatchObject([
            { content: 'to myself' },
        ])
    })

    it('lets only those with the role add to a list', async () => {
        const { owner, listId, shareList } = await withList()
        await shareList()
        const commenter = await createUser()
        const adder = await createUser()
        await addRole(listId, commenter, Commenter)
        await addRole(listId, adder, AddOnly)
        const add = async (userId: string) =>
            (await signIn(userId)).query('select add_list_entry($1, $2, $3)', [
                listId,
                'memex.test/b',
                'https://memex.test/b',
            ])

        await expect(add(commenter)).rejects.toThrow('not a member who can add')
        await add(adder)
        // The owner sharing again from their records leaves it there
        await owner.push([
            put(100, 'customLists', 7, { id: 7, name: 'Still reading' }),
        ])
        expect((await getList(null, listId)).entries).toHaveLength(2)
    })

    it('lets someone invited add pages from their own records', async () => {
        const { listId, shareList, owner } = await withList()
        const makeKey = 'select create_list_key($1, $2) as key'
        // Made before the list has reached the server
        const ownerClient = await signIn(owner.userId)
        const { key } = (await ownerClient.query(makeKey, [listId, 800]))
            .rows[0]
        await shareList()

        const friend = await setup()
        const friendClient = await signIn(friend.userId)
        const accept = async (k: string) =>
            (
                await friendClient.query(
                    'select accept_list_key($1, $2) as ok',
                    [listId, k],
                )
            ).rows[0].ok
        await expect(
            friendClient.query(makeKey, [listId, 800]),
        ).rejects.toThrow('only the owner can invite')
        const invited = async (k: string) =>
            (
                await (
                    await signIn(null)
                ).query('select get_invite($1, $2) as by', [listId, k])
            ).rows[0].by
        expect(await invited(key)).toEqual({
            creator: owner.userId,
            title: 'Reading',
        })
        expect(await invited('not-the-key-at-all')).toBeNull()
        expect(await accept('not-the-key-at-all')).toBe(false)
        expect(await accept(key)).toBe(true)

        await friend.push([
            put(1, 'customLists', 55, { id: 55, name: 'Reading' }),
            put(2, 'sharedListMetadata', 55, { localId: 55, remoteId: listId }),
            put(3, 'pageListEntries', [55, 'memex.test/theirs'], {
                listId: 55,
                pageUrl: 'memex.test/theirs',
                fullUrl: 'https://memex.test/theirs',
            }),
        ])
        const list = await getList(null, listId)
        expect(list.list.creator).toBe(owner.userId)
        expect(list.entries.map((e) => e.normalizedUrl)).toContain(
            'memex.test/theirs',
        )
    })

    it('keeps the entry ID a page link was made with', async () => {
        const { listId, shareList, save } = await withList()
        const entry = async (url: string) =>
            (
                await admin.query(
                    'select id from shared_list_entries where list_id = $1 and normalized_url = $2',
                    [listId, url],
                )
            ).rows[0]?.id
        const named = (url: string, sharedListEntry: string) =>
            save('followedListEntry', [listId, url], {
                followedList: listId,
                normalizedPageUrl: url,
                sharedListEntry,
            })

        await shareList()
        const after = randomUUID()
        await named('memex.test/a', after)
        expect(await entry('memex.test/a')).toEqual(after)

        const before = randomUUID()
        await named('memex.test/b', before)
        await save('pageListEntries', [7, 'memex.test/b'], {
            listId: 7,
            pageUrl: 'memex.test/b',
        })
        expect(await entry('memex.test/b')).toEqual(before)
    })

    it('says whether a page is in a list anyone can open', async () => {
        const { shareList, save } = await withList()
        // Its own address, as other tests share the usual one
        const url = `https://memex.test/${id()}`
        await save('pageListEntries', [7, 'memex.test/own'], {
            listId: 7,
            pageUrl: 'memex.test/own',
            fullUrl: url,
        })
        const shared = async () =>
            (
                await (
                    await signIn(null)
                ).query('select is_shared_page($1) as r', [url])
            ).rows[0].r
        await shareList({ private: true })
        expect(await shared()).toBe(false)
        await shareList({ private: false })
        expect(await shared()).toBe(true)
    })

    it("shows the owner's saved copy to readers only once allowed", async () => {
        const { listId, shareList, owner } = await withList()
        await shareList()
        const hash = createHash('sha256').update('memex.test/a').digest('hex')
        const snapshot = `${owner.userId}/pageArchive/${id()}`
        const html = `${owner.userId}/htmlBody/${hash}`
        const unshared = `${owner.userId}/htmlBody/${id()}`
        const stranger = await createUser()
        // A version can name any file, but only the owner's own are shown
        const another = `${stranger}/pageArchive/${id()}`
        const files = [snapshot, html, unshared, another]
        for (const [hours, path] of [another, snapshot].entries()) {
            await admin.query(
                `insert into page_versions (user_id, id, page_url, text_hash,
                    captured_at, archive_path, archive_format, archive_bytes)
                values ($1, $2, 'memex.test/a', 'x',
                    now() + make_interval(hours => $3), $4, 'x', 1)`,
                [owner.userId, randomUUID(), hours, path],
            )
        }
        for (const name of files) {
            await admin.query(
                "insert into storage.objects (bucket_id, name) values ('media', $1)",
                [name],
            )
        }
        // No policy opens a file: the shared-copy function signs for the path
        const seen = async (userId: string | null) => {
            const db = await signIn(userId)
            const { rows } = await db.query(
                'select name from storage.objects where name = any($1)',
                [files],
            )
            const copy = await db.query('select get_shared_copy($1, $2) as r', [
                listId,
                'memex.test/a',
            ])
            return {
                files: rows.map((r) => r.name).sort(),
                copy: copy.rows[0].r,
            }
        }
        const allow = async (userId: string) =>
            (await signIn(userId)).query(
                'select set_list_shows_copies($1, true)',
                [listId],
            )

        try {
            expect(await seen(null)).toEqual({ files: [], copy: null })
            await allow(stranger)
            expect(await seen(null)).toEqual({ files: [], copy: null })
            await allow(owner.userId)
            expect(await seen(null)).toEqual({
                files: [],
                copy: { path: snapshot, archive: true },
            })
            // Without a snapshot of the owner's own, the saved HTML
            await admin.query(
                'delete from page_versions where archive_path = $1',
                [snapshot],
            )
            expect(await seen(null)).toEqual({
                files: [],
                copy: { path: html, archive: false },
            })
            await shareList({ private: true })
            expect(await seen(null)).toEqual({ files: [], copy: null })
        } finally {
            await admin.query('begin')
            await admin.query("set local storage.allow_delete_query = 'true'")
            await admin.query(
                'delete from storage.objects where name = any($1)',
                [files],
            )
            await admin.query('commit')
        }
    })

    it('gives the owner, and no one else, a link for each role', async () => {
        const { listId, shareList, owner } = await withList()
        await shareList({ private: true })
        const keys = async (userId: string) =>
            (
                await (
                    await signIn(userId)
                ).query('select get_list_keys($1) as r', [listId])
            ).rows[0].r
        const made = await keys(owner.userId)
        expect(made.map((k) => k.role)).toEqual([100, 800])
        expect(await keys(owner.userId)).toEqual(made)
        expect(await keys(await createUser())).toEqual([])
    })

    it('keeps a list ID for its owner, and lets members leave', async () => {
        const { listId, shareList, remove, owner } = await withList()
        await shareList()
        const key = (
            await (
                await signIn(owner.userId)
            ).query('select create_list_key($1, 800) as key', [listId])
        ).rows[0].key
        const friend = await setup()
        const friendClient = await signIn(friend.userId)
        const accept = () =>
            friendClient.query('select accept_list_key($1, $2)', [listId, key])
        const role = async () =>
            (await friendClient.query('select list_role($1) as r', [listId]))
                .rows[0].r

        await accept()
        await friend.push([
            put(1, 'customLists', 55, { id: 55, name: 'Reading' }),
            put(2, 'sharedListMetadata', 55, { localId: 55, remoteId: listId }),
        ])
        await friend.push([del(3, 'customLists', 55)])
        expect(await role()).toBeNull()
        await accept()
        expect(await role()).toBe(800)

        // Unshared, then claimed by one who knows its ID
        await remove('sharedListMetadata', 7)
        await friend.push([
            put(4, 'customLists', 55, { id: 55, name: 'Mine now' }),
        ])
        expect(await getList(null, listId)).toBeNull()
        await shareList()
        expect((await getList(null, listId)).list.creator).toBe(owner.userId)
    })

    it('shows a profile by ID, set only by its owner', async () => {
        const userId = await createUser()
        const owner = await signIn(userId)
        const anon = await signIn(null)
        const read = async () =>
            (await anon.query('select get_profile($1) as r', [userId])).rows[0]
                .r
        expect(await read()).toBeNull()

        await owner.query('select set_profile($1, $2)', ['Sam', { bio: 'hi' }])
        await owner.query('select set_profile($1, $2)', [null, { site: 'x' }])
        expect(await read()).toEqual({
            displayName: 'Sam',
            public: { bio: 'hi', site: 'x' },
        })
        await expect(anon.query('select * from profiles')).rejects.toThrow(
            'permission denied',
        )
        await expect(
            anon.query('select set_profile($1, $2)', ['Eve', null]),
        ).rejects.toThrow('permission denied')
        const other = await signIn(await createUser())
        expect((await other.query('select * from profiles')).rows).toEqual([])
    })

    it('tells followers and note owners what is new, and no one else', async () => {
        const { owner, listId, noteId, save, shareList, shareNote } =
            await withList()
        await shareList()
        await shareNote()
        const follower = await signIn(await createUser())
        const stranger = await signIn(await createUser())
        const feed = async (db: typeof follower) =>
            (await db.query('select get_feed(20, 0) as r')).rows[0].r
        const state = async (db: typeof follower) =>
            (await db.query('select activity_at from feed_state')).rows[0]
                ?.activity_at

        await follower.query('select follow_list($1, true)', [listId])
        const followed = await follower.query(
            'select get_followed_lists() as r',
        )
        expect(followed.rows[0].r).toMatchObject([{ id: listId }])
        expect(await feed(follower)).toEqual([])
        expect(await state(follower)).toBeNull()

        // Editing a shared note is not news to anyone
        await save('annotations', 'memex.test/a/#1', {
            url: 'memex.test/a/#1',
            pageUrl: 'memex.test/a',
            comment: 'reworded',
        })
        expect(await state(follower)).toBeNull()

        const next = 'memex.test/b'
        await save('pageListEntries', [7, next], {
            listId: 7,
            pageUrl: next,
            fullUrl: `https://${next}`,
        })
        expect(await feed(follower)).toMatchObject([
            { type: 'entry', entry: { normalizedUrl: next } },
        ])
        expect(await state(follower)).toBeTruthy()
        expect(await feed(stranger)).toEqual([])
        expect(await state(stranger)).toBeUndefined()

        await follower.query('select add_reply($1, $2)', [noteId, 'nice'])
        expect(await feed(owner.db)).toMatchObject([
            { type: 'reply', reply: { content: 'nice' } },
        ])

        await follower.query('select follow_list($1, false)', [listId])
        expect(await feed(follower)).toEqual([])
    })
})
