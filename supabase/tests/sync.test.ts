/** @jest-environment node */
import { Client } from 'pg'
import { randomUUID, randomBytes } from 'crypto'

// Needs a running Supabase. See supabase/README.md
const url =
    process.env.SUPABASE_DB_URL ??
    'postgresql://postgres:postgres@127.0.0.1:54322/postgres'
if (!['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) {
    throw new Error('These tests create and delete users: localhost only')
}

const clients: Client[] = []
const users: string[] = []
let admin: Client

async function connect(): Promise<Client> {
    const client = new Client({ connectionString: url })
    await client.connect()
    // A forwarded port may not pass the close on, leaving the server to hold it
    await client.query("set idle_session_timeout = '2min'")
    clients.push(client)
    return client
}

/** A connection which is subject to row-level security, as the app's are */
async function signIn(userId: string | null): Promise<Client> {
    const client = await connect()
    await client.query(`set role ${userId ? 'authenticated' : 'anon'}`)
    if (userId) {
        await client.query(
            `select set_config('request.jwt.claims', $1, false)`,
            [JSON.stringify({ sub: userId, role: 'authenticated' })],
        )
    }
    return client
}

async function createUser() {
    const id = randomUUID()
    await admin.query('insert into auth.users (id) values ($1)', [id])
    users.push(id)
    return id
}

async function setup(userId?: string) {
    userId ??= await createUser()
    const db = await signIn(userId)
    const device = randomUUID()
    await db.query('select register_device($1, $2)', [device, 'test'])

    const push = async (changes: object[], as = db) => {
        const { rows } = await as.query('select sync_push($1, $2, $3) as seq', [
            device,
            '2026-12-24',
            JSON.stringify(changes),
        ])
        return Number(rows[0].seq)
    }
    const pull = async (after = 0, limit = 500) => {
        const { rows } = await db.query('select * from sync_pull($1, $2)', [
            after,
            limit,
        ])
        return rows
    }
    return { userId, db, device, push, pull }
}

const put = (sequence: number, collection: string, key: any, value: any) => ({
    sequence,
    collection,
    key,
    operation: 'put',
    value,
    changedWhen: 1_797_000_000_000,
})
const del = (sequence: number, collection: string, key: any) => ({
    sequence,
    collection,
    key,
    operation: 'delete',
})

const TABLES = ['devices', 'sync_state', 'records', 'record_history']

beforeAll(async () => {
    admin = await connect()
})

afterAll(async () => {
    for (const client of clients) {
        if (client !== admin) {
            await client.end()
        }
    }
    await admin?.query('delete from auth.users where id = any($1)', [users])
    await admin?.end()
})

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
