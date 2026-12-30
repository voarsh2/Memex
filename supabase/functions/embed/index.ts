// Turns the page texts which have no vectors yet into vectors. The database
// calls it when text arrives, and every minute for what is left over (see
// the meaning_search migration).
//
// It takes nothing from the caller and only embeds what is waiting, one run at
// a time, so anyone may call it. See _shared/embeddings.ts for its settings

import { embed, embeddingModel } from '../_shared/embeddings.ts'

declare const Deno: any
declare const EdgeRuntime: any

/** Parts sent at once: few, as a small computer may take long over each */
const BATCH = 2
/** A run starts no batch after this, leaving the rest to the next */
const RUN_MS = 30000

async function rpc(name: string, params: object) {
    const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    const response = await fetch(
        `${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/${name}`,
        {
            method: 'POST',
            headers: {
                apikey: key,
                Authorization: `Bearer ${key}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(params),
        },
    )
    const body = await response.text()
    if (!response.ok) {
        throw new Error(`${name}: ${response.status} ${body}`)
    }
    return body ? JSON.parse(body) : null
}

async function embedWaiting(model: string, holder: string) {
    const started = Date.now()
    try {
        while (
            Date.now() - started < RUN_MS &&
            (await rpc('claim_embedding', { p_holder: holder }))
        ) {
            const chunks = await rpc('chunks_to_embed', {
                p_model: model,
                p_limit: BATCH,
            })
            if (!chunks.length) {
                break
            }
            const vectors = await embed(
                chunks.map((part) => part.chunk),
                90000,
            )
            // Keep the single-worker lease valid across a slow embedding call.
            const renewed = await rpc('claim_embedding', { p_holder: holder })
            if (!renewed) {
                return
            }
            const [page] = chunks
            await rpc('save_page_chunks', {
                p_user: page.user_id,
                p_url_hash: page.url_hash,
                p_updated_at: page.updated_at,
                p_model: model,
                p_chunks: chunks.map((part, i) => ({
                    position: part.position,
                    embedding: vectors[i],
                })),
            })
        }
    } finally {
        await rpc('release_embedding', { p_holder: holder })
    }
}

Deno.serve(async (req: Request) => {
    const expected = Deno.env.get('EMBED_INTERNAL_TOKEN')
    if (!expected || req.headers.get('x-memex-embed-token') !== expected) {
        return new Response('Not found', { status: 404 })
    }
    const model = embeddingModel()
    if (model) {
        const holder = crypto.randomUUID()
        let claimed = false
        try {
            claimed = await rpc('claim_embedding', { p_holder: holder })
        } catch (err) {
            console.warn('Could not claim embedding lease', err)
            return new Response('Unavailable', { status: 503 })
        }
        if (!claimed) {
            return new Response(JSON.stringify({ started: false }), {
                headers: { 'Content-Type': 'application/json' },
            })
        }
        // The database does not wait for an answer, so the work goes on after it
        EdgeRuntime.waitUntil(
            embedWaiting(model, holder).catch((err) =>
                console.warn('Could not embed', err),
            ),
        )
    }
    return new Response(JSON.stringify({ started: !!model }), {
        headers: { 'Content-Type': 'application/json' },
    })
})
