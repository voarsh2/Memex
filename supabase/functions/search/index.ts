// The addresses of one's own pages matching a query: those with its words
// (search_pages) and, where an embeddings endpoint is set up, those nearest it
// in meaning (pages_near). Both run as the caller, so row-level security applies.
//
// POST { "query": "…" }, answered with ["address", …]
//
//   EMBEDDING_MAX_DISTANCE  optional: how far in meaning still counts, from 0
//                           (the same) up. Depends on the model
//
// See _shared/embeddings.ts for the endpoint's settings

import { withCors } from '../_shared/cors.ts'
import { embed, embeddingModel } from '../_shared/embeddings.ts'

declare const Deno: any

const answer = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    })

Deno.serve(
    withCors(async (req: Request) => {
        if (req.method !== 'POST') {
            return answer({ message: 'Only POST is accepted' }, 405)
        }
        const { query } = await req.json()

        const rpc = (name: string, params: object) =>
            fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/${name}`, {
                method: 'POST',
                headers: {
                    apikey: req.headers.get('apikey') ?? '',
                    Authorization: req.headers.get('Authorization') ?? '',
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(params),
            })

        // First, as it also turns away those not signed in
        const words = await rpc('search_pages', { p_query: query })
        if (!words.ok) {
            return answer(await words.json(), words.status)
        }
        const found = new Set<string>(await words.json())

        const model = embeddingModel()
        // Quotes ask for those very words
        if (model && !query.includes('"') && query.trim()) {
            try {
                const [vector] = await embed([query.slice(0, 500)], 2000)
                const response = await rpc('pages_near', {
                    p_model: model,
                    p_embedding: JSON.stringify(vector),
                })
                if (!response.ok) {
                    throw new Error(await response.text())
                }
                const near: { page_url: string; distance: number }[] =
                    await response.json()
                const limit = Number(
                    Deno.env.get('EMBEDDING_MAX_DISTANCE') || 0.265,
                )
                const close = near.filter((page) => page.distance <= limit)
                // For choosing the limit. No addresses, which are private
                console.log(
                    `Nearest in meaning: ${near
                        .slice(0, 5)
                        .map((page) => page.distance.toFixed(3))
                        .join(' ')}; ${close.length} within ${limit}`,
                )
                for (const page of close) {
                    found.add(page.page_url)
                }
            } catch (err) {
                // The words were searched, which is still an answer
                console.warn('Could not search by meaning', err)
            }
        }
        return answer([...found])
    }),
)
