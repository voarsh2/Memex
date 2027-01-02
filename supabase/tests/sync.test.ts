/** @jest-environment node */
import { Client } from 'pg'
import { randomBytes } from 'crypto'
import {
    admin,
    signIn,
    createUser,
    setup,
    put,
    release,
    del,
    start,
    finish,
} from './helpers'

const TABLES = ['devices', 'sync_state', 'records', 'record_history']

beforeAll(start)
afterEach(release)
afterAll(finish)

describe('access', () => {
    it('shows each person only their own rows', async () => {
        const alice = await setup()
        const bob = await setup()
        await alice.push([put(1, 'annotations', 'a', { comment: 'one' })])
        await alice.push([put(2, 'annotations', 'a', { comment: 'two' })])

        for (const table of TABLES) {
            const mine = await alice.db.query(
                `select user_id from public.${table}`,
            )
            expect(mine.rows.length).toBeGreaterThan(0)
            const theirs = await bob.db.query(
                `select user_id from public.${table} where user_id = $1`,
                [alice.userId],
            )
            expect(theirs.rows).toEqual([])
        }
        expect(await bob.pull()).toEqual([])
    })

    it('gives nothing to someone not signed in', async () => {
        const anon = await signIn(null)
        for (const table of TABLES) {
            await expect(
                anon.query(`select * from public.${table}`),
            ).rejects.toThrow('permission denied')
        }
        for (const call of [
            'select register_device(gen_random_uuid())',
            `select sync_push(gen_random_uuid(), '2026-12-24', '[]')`,
            'select * from sync_pull()',
            'select sync_acknowledge(gen_random_uuid(), 0)',
        ]) {
            await expect(anon.query(call)).rejects.toThrow('permission denied')
        }
    })

    it('refuses direct writes', async () => {
        const { db, push } = await setup()
        await push([put(1, 'pages', 'memex.test', { url: 'memex.test' })])
        for (const table of TABLES) {
            await expect(
                db.query(`delete from public.${table}`),
            ).rejects.toThrow('permission denied')
        }
        await expect(
            db.query('update public.records set version = 99'),
        ).rejects.toThrow('permission denied')
    })

    it("refuses a push from a device which isn't the caller's", async () => {
        const alice = await setup()
        const bob = await setup()
        await expect(
            bob.db.query(`select sync_push($1, '2026-12-24', '[]')`, [
                alice.device,
            ]),
        ).rejects.toThrow('unknown device')
    })
})

describe('push and pull', () => {
    it('ignores a repeated push, even after another device wrote', async () => {
        const first = await setup()
        const second = await setup(first.userId)
        const changes = [put(1, 'annotations', 'a', { comment: 'old' })]
        expect(await first.push(changes)).toBe(1)
        await second.push([put(1, 'annotations', 'a', { comment: 'new' })])

        // As after a lost reply
        expect(await first.push(changes)).toBe(1)

        const rows = await first.pull()
        expect(rows.map((r) => r.data.comment)).toEqual(['new'])
        expect(Number(rows[0].version)).toBe(2)
    })

    it('stores a note which arrives before its page', async () => {
        const { push, pull } = await setup()
        await push([put(1, 'annotations', 'p/#1', { pageUrl: 'p' })])
        await push([put(2, 'pages', 'p', { url: 'p' })])
        expect((await pull()).map((r) => r.collection)).toEqual([
            'annotations',
            'pages',
        ])
    })

    it('leaves a marker and keeps the text when a note is deleted', async () => {
        const { db, push, pull } = await setup()
        await push([put(1, 'annotations', 'a', { comment: 'keep me' })])
        await push([del(2, 'annotations', 'a')])

        const [row] = await pull()
        expect(row).toMatchObject({ deleted: true, data: null, key: 'a' })
        const history = await db.query('select data from record_history')
        expect(history.rows).toEqual([{ data: { comment: 'keep me' } }])
    })

    it('accepts long and compound keys', async () => {
        const { push, pull } = await setup()
        const long = 'memex.test/' + randomBytes(5000).toString('hex')
        await push([
            put(1, 'pages', long, { url: long }),
            put(2, 'visits', [1700000000000, long], { url: long }),
        ])
        await push([put(3, 'pages', long, { url: long, lang: 'en' })])
        const rows = await pull()
        expect(rows.map((r) => r.collection)).toEqual(['visits', 'pages'])
        expect(rows[1].key).toBe(long)
    })

    it('saves nothing from a push holding a malformed change', async () => {
        const { push, pull } = await setup()
        await expect(
            push([
                put(1, 'pages', 'a', { url: 'a' }),
                { sequence: 2, collection: 'pages', key: 'b' },
            ]),
        ).rejects.toThrow('malformed change')
        expect(await pull()).toEqual([])
    })

    it('returns everything once when pulled in pages', async () => {
        const { push, pull } = await setup()
        await push([1, 2, 3, 4, 5].map((n) => put(n, 'pages', `p${n}`, { n })))
        const seen: number[] = []
        let cursor = 0
        for (;;) {
            const rows = await pull(cursor, 2)
            if (!rows.length) {
                break
            }
            seen.push(...rows.map((r) => r.data.n))
            cursor = Number(rows[rows.length - 1].version)
        }
        expect(seen).toEqual([1, 2, 3, 4, 5])
    })

    it('makes a second push wait, so a pull cannot skip a version', async () => {
        const first = await setup()
        const second = await setup(first.userId)

        await first.db.query('begin')
        await first.push([put(1, 'pages', 'a', { url: 'a' })])
        let secondDone = false
        const pending = second
            .push([put(1, 'pages', 'b', { url: 'b' })])
            .then(() => (secondDone = true))
        await new Promise((resolve) => setTimeout(resolve, 500))

        expect(secondDone).toBe(false)
        const reader = await signIn(first.userId)
        expect((await reader.query('select * from sync_pull()')).rows).toEqual(
            [],
        )

        await first.db.query('commit')
        await pending
        expect((await first.pull()).map((r) => r.key)).toEqual(['a', 'b'])
    })
})

describe('page text', () => {
    const texts = (db: Client, list: object[]) =>
        db.query('select sync_push_texts($1)', [JSON.stringify(list)])
    const stored = async (db: Client) =>
        (await db.query('select page_url, text from page_texts')).rows

    it('is kept per person, and never replaced with nothing', async () => {
        const alice = await setup()
        const bob = await setup()
        await texts(alice.db, [{ url: 'a', text: 'first' }])
        await texts(alice.db, [{ url: 'a', text: 'second' }])
        await texts(alice.db, [{ url: 'a', text: '' }, { url: 'a' }])

        expect(await stored(alice.db)).toEqual([
            { page_url: 'a', text: 'second' },
        ])
        expect(await stored(bob.db)).toEqual([])
        await expect(alice.db.query('delete from page_texts')).rejects.toThrow(
            'permission denied',
        )
        const anon = await signIn(null)
        await expect(texts(anon, [])).rejects.toThrow('permission denied')
    })

    it('can be downloaded only by its owner', async () => {
        const alice = await setup()
        const bob = await setup()
        await texts(alice.db, [{ url: 'a', text: 'mine' }])
        const wanted = async (db: Client) =>
            (
                await db.query('select * from sync_page_texts($1)', [
                    JSON.stringify(['a', 'missing']),
                ])
            ).rows

        expect(await wanted(alice.db)).toEqual([
            { page_url: 'a', text: 'mine' },
        ])
        expect(await wanted(bob.db)).toEqual([])
        await expect(wanted(await signIn(null))).rejects.toThrow(
            'permission denied',
        )
    })

    it('goes when its page is deleted', async () => {
        const { db, push } = await setup()
        await push([put(1, 'pages', 'a', { url: 'a' })])
        await texts(db, [
            { url: 'a', text: 'gone' },
            { url: 'b', text: 'stays' },
        ])
        await push([del(2, 'pages', 'a')])
        expect(await stored(db)).toEqual([{ page_url: 'b', text: 'stays' }])
    })
})

describe('stored files', () => {
    it('can be used only by their owner', async () => {
        const alice = await setup()
        const bob = await setup()
        const mine = (await alice.db.query('select auth.uid()::text as id'))
            .rows[0].id
        const add = (db: Client, name: string) =>
            db.query(
                "insert into storage.objects (bucket_id, name) values ('media', $1)",
                [name],
            )
        const visible = async (db: Client) =>
            (
                await db.query(
                    "select name from storage.objects where bucket_id = 'media'",
                )
            ).rows.map((row) => row.name)

        // Undone afterwards, as files cannot be deleted through SQL
        await alice.db.query('begin')
        try {
            await add(alice.db, `${mine}/htmlBody/a`)
            expect(await visible(alice.db)).toEqual([`${mine}/htmlBody/a`])
        } finally {
            await alice.db.query('rollback')
        }
        await expect(add(bob.db, `${mine}/htmlBody/b`)).rejects.toThrow(
            'row-level security',
        )
        expect(await visible(bob.db)).toEqual([])
    })
})

describe('files of deleted accounts', () => {
    it('are listed for removal once their owner is gone', async () => {
        const gone = await createUser()
        const stays = await createUser()
        const listed = async () =>
            (await admin.query('select ownerless_files() as name')).rows
                .map((row) => row.name)
                .filter((name) => /\/cleanup-test$/.test(name))

        // Undone afterwards, as files cannot be deleted through SQL
        await admin.query('begin')
        try {
            for (const id of [gone, stays]) {
                await admin.query(
                    "insert into storage.objects (bucket_id, name) values ('media', $1)",
                    [`${id}/htmlBody/cleanup-test`],
                )
            }
            expect(await listed()).toEqual([])
            await admin.query('delete from auth.users where id = $1', [gone])
            expect(await listed()).toEqual([`${gone}/htmlBody/cleanup-test`])
        } finally {
            await admin.query('rollback')
        }
    })

    it('are listed only for the server', async () => {
        const { db } = await setup()
        await expect(db.query('select ownerless_files()')).rejects.toThrow(
            'permission denied',
        )
    })
})

describe('forgetting deletions', () => {
    const acknowledge = (who: Awaited<ReturnType<typeof setup>>, to: number) =>
        who.db.query('select sync_acknowledge($1, $2)', [who.device, to])
    const markers = async (userId: string) =>
        (
            await admin.query(
                'select key from public.records where user_id = $1 and deleted',
                [userId],
            )
        ).rows.length
    const latest = async (who: Awaited<ReturnType<typeof setup>>) =>
        Number((await who.pull()).slice(-1)[0].version)

    it('removes a marker only once every device has it', async () => {
        const first = await setup()
        const second = await setup(first.userId)
        await first.push([put(1, 'pages', 'a.test', { url: 'a.test' })])
        await first.push([del(2, 'pages', 'a.test')])
        const version = await latest(first)

        await acknowledge(first, version)
        expect(await markers(first.userId)).toBe(1)
        await acknowledge(second, version - 1)
        expect(await markers(first.userId)).toBe(1)
        await acknowledge(second, version)
        expect(await markers(first.userId)).toBe(0)
    })

    it('does not wait for the web app, or a device long unused', async () => {
        const first = await setup()
        const gone = await setup(first.userId)
        const web = await setup(first.userId)
        await web.db.query('select register_device($1, $2)', [
            web.device,
            'web',
        ])
        await admin.query(
            `update public.devices set name = 'web' where id = $1`,
            [web.device],
        )
        await first.push([put(1, 'pages', 'a.test', { url: 'a.test' })])
        await first.push([del(2, 'pages', 'a.test')])
        const version = await latest(first)

        await acknowledge(first, version)
        expect(await markers(first.userId)).toBe(1)
        await admin.query(
            `update public.devices set seen_at = now() - interval '91 days'
                where id = $1`,
            [gone.device],
        )
        await acknowledge(first, version)
        expect(await markers(first.userId)).toBe(0)
    })
})
