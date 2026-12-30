/** @jest-environment node */
import type { Client } from 'pg'
import { randomUUID } from 'crypto'
import {
    admin,
    signIn,
    setup,
    put,
    del,
    release,
    start,
    finish,
} from './helpers'

beforeAll(start)
afterEach(release)
afterAll(finish)

const page = (seq: number, url: string, fullTitle: string) =>
    put(seq, 'pages', url, { url, fullTitle })

const search = async (db: Client, query: string) => {
    const { rows } = await db.query('select search_pages($1) as urls', [query])
    return (rows[0].urls as string[]).sort()
}

async function library() {
    const user = await setup()
    await user.push([
        page(1, 'cooking.example.com/bread', 'Baking sourdough at home'),
        page(2, 'example.org/physics', 'Quantum computing explained'),
        page(3, 'example.net/zh', '中文测试页面'),
        put(4, 'annotations', 'note', {
            pageUrl: 'example.org/physics',
            comment: 'read the part on entanglement',
            body: 'superposition of states',
        }),
    ])
    await user.db.query('select sync_push_texts($1)', [
        JSON.stringify([
            {
                url: 'cooking.example.com/bread',
                text: 'The starter was running late, so the loaves proved overnight',
            },
        ]),
    ])
    return user
}

describe('search', () => {
    const BREAD = ['cooking.example.com/bread']
    const PHYSICS = ['example.org/physics']

    it('finds pages by title, address, notes, highlights and text', async () => {
        const { db } = await library()
        expect(await search(db, 'sourdough')).toEqual(BREAD)
        expect(await search(db, 'cooking')).toEqual(BREAD)
        expect(await search(db, 'entanglement')).toEqual(PHYSICS)
        expect(await search(db, 'superposition')).toEqual(PHYSICS)
        expect(await search(db, 'overnight')).toEqual(BREAD)
    })

    it('finds a page by what a copy of it said', async () => {
        const { db } = await library()
        await db.query(
            `insert into page_versions (id, page_url, text_hash, captured_at,
                text, archive_path, archive_format, archive_bytes)
            values (gen_random_uuid(), 'example.org/physics', 'hash', now(),
                'an update about neutrinos', 'path', 'format', 1)`,
        )
        expect(await search(db, 'neutrino')).toEqual(PHYSICS)
        expect(await search(db, 'neutrinos entanglement')).toEqual(PHYSICS)
        expect(await search(db, '"about neutrinos"')).toEqual(PHYSICS)
    })

    it('matches other forms and the starts of words', async () => {
        const { db } = await library()
        expect(await search(db, 'run')).toEqual(BREAD)
        expect(await search(db, 'sourd')).toEqual(BREAD)
    })

    it('needs every word, wherever each one is', async () => {
        const { db } = await library()
        expect(await search(db, 'sourdough overnight')).toEqual(BREAD)
        expect(await search(db, 'sourdough entanglement')).toEqual([])
    })

    it('looks for quoted words together', async () => {
        const { db } = await library()
        expect(await search(db, '"proved overnight"')).toEqual(BREAD)
        expect(await search(db, '"overnight proved"')).toEqual([])
    })

    it('forgives a mistyped word of a title', async () => {
        const { db } = await library()
        expect(await search(db, 'quantm')).toEqual(PHYSICS)
        expect(await search(db, 'zzzzzz')).toEqual([])
    })

    it('finds Chinese, and words too common to be indexed', async () => {
        const { db } = await library()
        expect(await search(db, '测试')).toEqual(['example.net/zh'])
        expect(await search(db, 'the loaves')).toEqual(BREAD)
    })

    it('takes punctuation as nothing special', async () => {
        const { db } = await library()
        for (const query of ["'", '&|!():*', '"', '\\', '%', '   ']) {
            await search(db, query)
        }
        expect(await search(db, "sourdough's")).toEqual(BREAD)
    })

    it('forgets what was deleted', async () => {
        const { db, push } = await library()
        await push([del(5, 'annotations', 'note')])
        expect(await search(db, 'entanglement')).toEqual([])
    })

    it('searches only one’s own pages', async () => {
        await library()
        const other = await setup()
        expect(await search(other.db, 'sourdough')).toEqual([])
        expect(await search(other.db, '测试')).toEqual([])
    })

    it('is closed to those not signed in', async () => {
        const anon = await signIn(null)
        await expect(search(anon, 'sourdough')).rejects.toThrow(
            'permission denied',
        )
    })
})

describe('search by meaning', () => {
    const URL = 'cooking.example.com/bread'
    const near = async (db: Client, model = 'model') => {
        const { rows } = await db.query(
            'select page_url from pages_near($1, $2)',
            [model, '[1, 0, 0]'],
        )
        return rows.map((row) => row.page_url)
    }
    /** As the embed function saves them, for one person's text */
    const save = (userId: string, updatedAt?: string) =>
        admin.query(
            `select save_page_chunks(user_id, encode(url_hash, 'hex'),
                coalesce($2, updated_at), 'model', '[
                    {"position": 0, "embedding": [1, 0, 0]},
                    {"position": 1, "embedding": [0, 1, 0]}]')
            from page_texts where user_id = $1`,
            [userId, updatedAt ?? null],
        )

    it('finds one’s own pages by their vectors', async () => {
        const { db, userId } = await library()
        await save(userId)
        expect(await near(db)).toEqual([URL])
        // Another model's vectors are not comparable
        expect(await near(db, 'another')).toEqual([])
        const other = await setup()
        expect(await near(other.db)).toEqual([])
    })

    it('saves nothing for text which changed while being embedded', async () => {
        const { db, userId } = await library()
        await save(userId, '2000-01-01')
        expect(await near(db)).toEqual([])
    })

    it('forgets the vectors of changed and deleted text', async () => {
        const { db, userId, push } = await library()
        await save(userId)
        await db.query('select sync_push_texts($1)', [
            JSON.stringify([{ url: URL, text: 'Something else entirely' }]),
        ])
        expect(await near(db)).toEqual([])
        await save(userId)
        await push([del(5, 'pages', URL)])
        expect(await near(db)).toEqual([])
    })

    /** Undone afterwards: the database may be embedding other pages */
    const undone = async (run: () => Promise<void>) => {
        await admin.query('begin')
        try {
            await run()
        } finally {
            await admin.query('rollback')
        }
    }

    it('hands out the parts of a long text until each has a vector', async () => {
        const { db, userId } = await library()
        await db.query('select sync_push_texts($1)', [
            JSON.stringify([{ url: URL, text: 'word '.repeat(600) }]),
        ])
        await undone(async () => {
            // Leaves this page the only one waiting. Held until rolled back,
            // so that other test files can't add more
            await admin.query(
                'lock table page_texts in share row exclusive mode',
            )
            await admin.query('delete from page_texts where user_id <> $1', [
                userId,
            ])
            const waiting = async () => {
                const { rows } = await admin.query(
                    `select "position", length(chunk) as length
                    from chunks_to_embed('model', 100)`,
                )
                return rows.map((row) => [row.position, row.length])
            }
            // 3,000 characters
            expect(await waiting()).toEqual([
                [0, 1500],
                [1, 1500],
                [2, 400],
            ])
            await save(userId)
            expect(await waiting()).toEqual([[2, 400]])
            // With every part saved the page is no longer looked at
            await admin.query(
                `select save_page_chunks(user_id, encode(url_hash, 'hex'),
                    updated_at, 'model',
                    '[{"position": 2, "embedding": [0, 0, 1]}]')
                from page_texts where user_id = $1`,
                [userId],
            )
            const marked = async () =>
                (
                    await admin.query(
                        'select embedded_model from page_texts where user_id = $1',
                        [userId],
                    )
                ).rows[0].embedded_model
            expect(await marked()).toBe('model')
            expect(await waiting()).toEqual([])
            await admin.query(
                `update page_texts set text = 'new words' where user_id = $1`,
                [userId],
            )
            expect(await marked()).toBeNull()
            expect(await waiting()).toEqual([[0, 9]])
        })
    })

    it('records which page copies were deleted', async () => {
        const { db, userId } = await library()
        const id = randomUUID()
        await admin.query(
            `insert into page_versions (user_id, id, page_url, text_hash,
                captured_at, archive_path, archive_format, archive_bytes)
            values ($1, $2, 'a.com', 'hash', now(), 'path', 'format', 1)`,
            [userId, id],
        )
        await db.query('delete from page_versions where id = $1', [id])
        const { rows } = await db.query('select id from page_version_deletions')
        expect(rows).toEqual([{ id }])
    })

    it('lets one run embed at a time', async () => {
        const claim = async (holder: string) => {
            const { rows } = await admin.query(
                'select claim_embedding($1) as held',
                [holder],
            )
            return rows[0].held
        }
        const [first, second] = [randomUUID(), randomUUID()]
        await undone(async () => {
            await admin.query(`update embed_lease set until = '-infinity'`)
            expect(await claim(first)).toBe(true)
            expect(await claim(first)).toBe(true)
            expect(await claim(second)).toBe(false)
            await admin.query('select release_embedding($1)', [first])
            expect(await claim(second)).toBe(true)
        })
    })

    it('leaves embedding to the server', async () => {
        const { db } = await library()
        for (const call of [
            `select * from chunks_to_embed('model')`,
            'select claim_embedding(gen_random_uuid())',
            'select release_embedding(gen_random_uuid())',
            `select save_page_chunks(gen_random_uuid(), '', now(), 'm', '[]')`,
            'select request_embedding()',
        ]) {
            await expect(db.query(call)).rejects.toThrow('permission denied')
        }
    })
})
