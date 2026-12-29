// A one-time code which signs the caller in a second time, so that the
// extension and the web app can share a sign-in. Each gets a session of its
// own: two holders of one would sign each other out as it is renewed.
//
// POST with the caller's session answers { token }, to be given to
// /auth/v1/verify as { type: 'magiclink', token_hash: token }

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
        // The address is only taken from the session, never from the request
        if (!user?.email) {
            return reply(401, { error: { message: 'Sign in first' } })
        }
        const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
        const link = await fetch(`${server}/auth/v1/admin/generate_link`, {
            method: 'POST',
            headers: {
                apikey: key,
                Authorization: `Bearer ${key}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ type: 'magiclink', email: user.email }),
        })
        if (!link.ok) {
            return reply(502, { error: { message: 'Could not make a code' } })
        }
        return reply(200, { token: (await link.json()).hashed_token })
    }),
)
