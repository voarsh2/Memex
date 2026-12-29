// A link to the copy of a page which a shared list shows its readers.
//
// POST { listId, url } answers { url, archive }: a short-lived signed URL,
// opens that one file for a short while, and is null if no copy is shown.
// Whether one is, the database decides for the caller, signed in or not

import { withCors } from '../_shared/cors.ts'

const SECONDS = 60

const reply = (status: number, body: object) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    })

async function call(path: string, headers: HeadersInit, body: object) {
    const response = await fetch(`${Deno.env.get('SUPABASE_URL')}${path}`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    })
    if (!response.ok) {
        throw new Error(`${path}: ${response.status}`)
    }
    return response.json()
}

Deno.serve(
    withCors(async (req: Request) => {
        if (req.method !== 'POST') {
            return reply(405, { error: { message: 'Only POST is accepted' } })
        }
        const body = await req.json().catch(() => null)
        const listId = body?.listId
        const url = body?.url
        if (typeof listId !== 'string' || typeof url !== 'string') {
            return reply(400, { error: { message: 'Give a listId and a url' } })
        }
        try {
            // As the caller
            const authorization = req.headers.get('Authorization')
            const copy = await call(
                '/rest/v1/rpc/get_shared_copy',
                {
                    apikey: req.headers.get('apikey') ?? '',
                    ...(authorization && { Authorization: authorization }),
                },
                { p_list: listId, p_url: url },
            )
            if (!copy) {
                return reply(200, { url: null })
            }
            const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
            const [signed] = await call(
                '/storage/v1/object/sign/media',
                { apikey: key, Authorization: `Bearer ${key}` },
                { paths: [copy.path], expiresIn: SECONDS },
            )
            const baseUrl = Deno.env.get('SUPABASE_URL')
            return reply(200, {
                url: new URL(`/storage/v1${signed.signedURL}`, baseUrl).href,
                archive: copy.archive,
            })
        } catch (error) {
            return reply(502, { error: { message: (error as Error).message } })
        }
    }),
)
