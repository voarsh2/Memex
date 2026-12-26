// Passes a chat request from a signed-in user to the server's AI gateway, which
// must speak the OpenAI chat format. The key stays here.
//
//   AI_GATEWAY_URL  e.g. https://gateway.example.com/v1
//   AI_GATEWAY_KEY
//   AI_MODEL        optional: the model used when none is chosen
//
// POST asks a question. GET lists the models to choose from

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

Deno.serve(async (req: Request) => {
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

    if (req.method === 'GET') {
        const listed = await fetch(`${base}/models`, { headers: auth })
        if (!listed.ok) {
            await listed.body?.cancel()
            return problem(listed.status, 'The gateway did not list its models')
        }
        const { data } = await listed.json()
        return new Response(
            JSON.stringify({
                data: data.map(({ id, name }) => ({ id, name })),
                default: Deno.env.get('AI_MODEL') || data[0]?.id,
            }),
            { headers: { 'Content-Type': 'application/json' } },
        )
    }

    const { model, messages } = await req.json()
    const answer = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...auth },
        body: JSON.stringify({
            model: model || Deno.env.get('AI_MODEL'),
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
})
