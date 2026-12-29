// The web app is served from another address than Supabase, so a browser asks
// before each call, and hides any answer which does not allow it. Not every
// gateway in front of the functions does this for them

const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers':
        'authorization, x-client-info, apikey, content-type',
}

export const withCors =
    (handle: (req: Request) => Promise<Response>) => async (req: Request) => {
        if (req.method === 'OPTIONS') {
            return new Response(null, { status: 204, headers })
        }
        const response = await handle(req)
        response.headers.set('Access-Control-Allow-Origin', '*')
        return response
    }
