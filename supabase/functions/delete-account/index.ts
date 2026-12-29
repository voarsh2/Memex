// Deletes the caller's own account. Their records go with the user, and the
// database then has cleanup-files remove their stored files.
//
// POST with the caller's session answers {}

import { withCors } from '../_shared/cors.ts'

const reply = (status: number, body: object) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    })

Deno.serve(
    withCors(async (req: Request) => {
        if (req.method !== 'POST') {
            return reply(405, { error: { message: 'Only POST is accepted' } })
        }
        const server = Deno.env.get('SUPABASE_URL')
        const who = await fetch(`${server}/auth/v1/user`, {
            headers: {
                apikey: req.headers.get('apikey') ?? '',
                Authorization: req.headers.get('Authorization') ?? '',
            },
        })
        const user = who.ok ? await who.json() : null
        // Who is deleted is only taken from the session, never from the request
        if (!user?.id) {
            return reply(401, { error: { message: 'Sign in first' } })
        }
        const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
        const deleted = await fetch(
            `${server}/auth/v1/admin/users/${user.id}`,
            {
                method: 'DELETE',
                headers: { apikey: key, Authorization: `Bearer ${key}` },
            },
        )
        if (!deleted.ok) {
            console.error(deleted.status, await deleted.text())
            return reply(502, {
                error: { message: 'Could not delete the account' },
            })
        }
        return reply(200, {})
    }),
)
