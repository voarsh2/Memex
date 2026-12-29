// Passes a chat request from a signed-in user to the server's AI gateway, which
// must speak the OpenAI chat format. The key stays here.
//
//   AI_GATEWAY_URL  e.g. https://gateway.example.com/v1
//   AI_GATEWAY_KEY
//   AI_MODEL        optional: the model used when none is chosen
//
// POST asks a question. GET lists the models to choose from
//
// TODO: before offering this as a hosted service, cap what each account can use:
// anyone signed in can send as much as they like, at the gateway's cost
// TODO: let a space set its own model (a table of its own). For now each person
// uses the model they chose, else AI_MODEL
// TODO: the extension's "own API key" option, direct to OpenAI, is untested

import { withCors } from '../_shared/cors.ts'

declare const Deno: any

const problem = (status: number, message: string) =>
    new Response(JSON.stringify({ error: { message } }), {
        status,
        headers: { 'Content-Type': 'application/json' },
    })

/** The deployment does not check this for functions, so it is done here */
async function isSignedIn(req: Request) {
    const response = await fetch(
        `${Deno.env.get('SUPABASE_URL')}/auth/v1/user`,
        {
            headers: {
                apikey: req.headers.get('apikey') ?? '',
                Authorization: req.headers.get('Authorization') ?? '',
            },
        },
    )
    await response.body?.cancel()
    return response.ok
}

Deno.serve(
    withCors(async (req: Request) => {
        if (req.method !== 'POST' && req.method !== 'GET') {
            return problem(405, 'Only GET and POST are accepted')
        }
        if (!(await isSignedIn(req))) {
            return problem(401, 'Sign in to use AI')
        }
        const gateway = Deno.env.get('AI_GATEWAY_URL')
        if (!gateway) {
            return problem(503, 'No AI gateway is set up on the server')
        }
        const base = gateway.replace(/\/+$/, '')
        const key = Deno.env.get('AI_GATEWAY_KEY')
        const auth: { [name: string]: string } = key
            ? { Authorization: `Bearer ${key}` }
            : {}

        const listModels = async () => {
            const listed = await fetch(`${base}/models`, { headers: auth })
            if (!listed.ok) {
                await listed.body?.cancel()
                return { status: listed.status, data: null }
            }
            const { data } = await listed.json()
            return {
                status: listed.status,
                data: data.map(({ id, name }) => ({ id, name })),
                default: Deno.env.get('AI_MODEL') || data[0]?.id,
            }
        }
        const notListed = 'The gateway did not list its models'

        if (req.method === 'GET') {
            const { status, ...models } = await listModels()
            if (!models.data) {
                return problem(status, notListed)
            }
            return new Response(JSON.stringify(models), {
                headers: { 'Content-Type': 'application/json' },
            })
        }

        const { model, messages } = await req.json()
        let chosen = model || Deno.env.get('AI_MODEL')
        if (!chosen) {
            const models = await listModels()
            if (!models.data) {
                return problem(models.status, notListed)
            }
            chosen = models.default
        }
        const answer = await fetch(`${base}/chat/completions`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...auth },
            body: JSON.stringify({
                model: chosen,
                messages,
                stream: true,
            }),
        })
        return new Response(answer.body, {
            status: answer.status,
            headers: {
                'Content-Type':
                    answer.headers.get('Content-Type') ?? 'text/event-stream',
            },
        })
    }),
)
