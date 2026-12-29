import { Client } from 'pg'
import { randomUUID } from 'crypto'

// Needs a running Supabase. See supabase/README.md
const url =
    process.env.SUPABASE_DB_URL ??
    'postgresql://postgres:postgres@127.0.0.1:54322/postgres'
if (!['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) {
    throw new Error('These tests create and delete users: localhost only')
}

const clients: Client[] = []
const sessions: number[] = []
const users: string[] = []
export let admin: Client

export async function connect(): Promise<Client> {
    const client = new Client({ connectionString: url })
    await client.connect()
    // A forwarded port may not pass a close on, leaving the server to hold the
    // session: finish() ends those, and this ends them if a run is cut short
    await client.query("set idle_session_timeout = '2min'")
    const { rows } = await client.query('select pg_backend_pid() as pid')
    sessions.push(rows[0].pid)
    clients.push(client)
    return client
}

/** A connection which is subject to row-level security, as the app's are */
export async function signIn(userId: string | null): Promise<Client> {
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

export async function createUser() {
    const id = randomUUID()
    await admin.query('insert into auth.users (id) values ($1)', [id])
    users.push(id)
    return id
}

export async function setup(userId?: string) {
    userId ??= await createUser()
    const db = await signIn(userId)
    const device = randomUUID()
    await db.query('select register_device($1, $2)', [device, 'test'])

    // As the apps do, unless told not to copy what a space shared holds
    const push = async (changes: object[], as = db, copy = true) => {
        const { rows } = await as.query('select sync_push($1, $2, $3) as seq', [
            device,
            '2026-12-24',
            JSON.stringify(changes),
        ])
        while (copy && (await shareContinue(as)) > 0) {}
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

/** Copies the next part, and says how much is left */
export async function shareContinue(db: Client, size = 500) {
    const { rows } = await db.query('select share_continue($1) as left', [size])
    return Number(rows[0].left)
}

export const put = (
    sequence: number,
    collection: string,
    key: any,
    value: any,
) => ({
    sequence,
    collection,
    key,
    operation: 'put',
    value,
    changedWhen: 1_797_000_000_000,
})
export const del = (sequence: number, collection: string, key: any) => ({
    sequence,
    collection,
    key,
    operation: 'delete',
})

export async function start() {
    admin = await connect()
}

/**
 * Closes what a test opened, as the database takes only so many connections.
 * The sessions are ended on the server too, where a close may not arrive
 */
export async function release() {
    for (const client of clients.splice(0)) {
        if (client === admin) {
            clients.push(client)
        } else {
            await client.end()
        }
    }
    await admin?.query(
        `select pg_terminate_backend(pid) from pg_stat_activity
            where pid = any($1) and pid <> pg_backend_pid()`,
        [sessions.splice(1)],
    )
}

/** Removes the users made, and everything of theirs with them */
export async function finish() {
    await release()
    await admin?.query('delete from auth.users where id = any($1)', [users])
    await admin?.end()
}
