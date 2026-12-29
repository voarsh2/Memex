// Fetches a web page for the web app's reader, which a browser may not do itself.
//
// POST { url } answers { url, html }, url being where any redirects ended.
// Open to the signed in, and to anyone for a page which has been shared
//
// TODO: before offering this as a hosted service, limit how much each account
// and visitor can fetch. A name could also be made to resolve elsewhere between
// being checked and being fetched: connect to the checked address to close that

import { withCors } from '../_shared/cors.ts'

declare const Deno: any

const MAX_BYTES = 10 * 1024 * 1024
const MAX_REDIRECTS = 5
const TIMEOUT_MS = 15000

const reply = (status: number, body: object) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    })
const problem = (status: number, message: string) =>
    reply(status, { error: { message } })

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

async function isShared(url: string, req: Request) {
    const response = await fetch(
        `${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/is_shared_page`,
        {
            method: 'POST',
            headers: {
                apikey: req.headers.get('apikey') ?? '',
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ p_url: url }),
        },
    )
    return response.ok && (await response.json()) === true
}

/** Not this machine, its network, or an address with a special meaning */
function isPublicAddress(address: string) {
    const v4 = address.match(/^(?:::ffff:)?(\d+)\.(\d+)\.\d+\.\d+$/i)
    if (v4) {
        const [a, b] = [Number(v4[1]), Number(v4[2])]
        return !(
            a === 0 ||
            a === 10 ||
            a === 127 ||
            a >= 224 ||
            (a === 100 && b >= 64 && b < 128) ||
            (a === 169 && b === 254) ||
            (a === 172 && b >= 16 && b < 32) ||
            (a === 192 && (b === 168 || b === 0)) ||
            (a === 198 && (b === 18 || b === 19))
        )
    }
    // Only global unicast IPv6, and not 6to4, which carries an IPv4 address
    return /^[23][0-9a-f]{3}:/i.test(address) && !/^2002:/.test(address)
}

async function checkAddress(url: URL) {
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        throw new Error('Only web pages can be fetched')
    }
    const host = url.hostname.replace(/^\[|\]$/g, '')
    const addresses: string[] = /^[\d.]+$|:/.test(host)
        ? [host]
        : (
              await Promise.all(
                  ['A', 'AAAA'].map((type) =>
                      Deno.resolveDns(host, type).catch(() => []),
                  ),
              )
          ).flat()
    if (!addresses.length || !addresses.every(isPublicAddress)) {
        throw new Error('That address is not a public one')
    }
}

async function readHtml(response: Response) {
    const type = response.headers.get('Content-Type') ?? ''
    if (!response.ok || !/html/i.test(type)) {
        await response.body?.cancel()
        throw new Error(
            response.ok
                ? 'That address is not a web page'
                : `The site answered ${response.status}`,
        )
    }
    const chunks: Uint8Array[] = []
    let size = 0
    for await (const chunk of response.body as any) {
        size += chunk.length
        if (size > MAX_BYTES) {
            throw new Error('The page is too large')
        }
        chunks.push(chunk)
    }
    const bytes = await new Blob(chunks).arrayBuffer()
    const declared =
        type.match(/charset=["']?([\w-]+)/i)?.[1] ??
        new TextDecoder()
            .decode(bytes.slice(0, 2048))
            .match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1]
    try {
        return new TextDecoder(declared ?? 'utf-8').decode(bytes)
    } catch {
        return new TextDecoder().decode(bytes) // An unknown charset
    }
}

/** Redirects are followed by hand, so each address is checked */
async function fetchPage(address: string) {
    const signal = AbortSignal.timeout(TIMEOUT_MS)
    let url = new URL(address)
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        url.username = url.password = ''
        await checkAddress(url)
        const response = await fetch(url, {
            redirect: 'manual',
            signal,
            headers: {
                Accept: 'text/html,application/xhtml+xml',
                'User-Agent': 'Mozilla/5.0 (compatible; MemexReader)',
            },
        })
        const location = response.headers.get('Location')
        if (response.status < 300 || response.status >= 400 || !location) {
            return { url: url.href, html: await readHtml(response) }
        }
        await response.body?.cancel()
        url = new URL(location, url)
    }
    throw new Error('Too many redirects')
}

Deno.serve(
    withCors(async (req: Request) => {
        if (req.method !== 'POST') {
            return problem(405, 'Only POST is accepted')
        }
        const body = await req.json().catch(() => null)
        const url = body?.url
        if (typeof url !== 'string') {
            return problem(400, 'Give the url of a page')
        }
        if (!(await isSignedIn(req)) && !(await isShared(url, req))) {
            return problem(401, 'Sign in to read this page')
        }
        try {
            return reply(200, await fetchPage(url))
        } catch (error) {
            return problem(502, (error as Error).message)
        }
    }),
)
