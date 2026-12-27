// Removes the stored files of accounts which have been deleted. The database
// calls it when a user is deleted (see the file_cleanup migration).
//
// It takes nothing from the caller and only removes files which no account
// owns, so anyone may call it. Each run takes all of them, so a run which was
// missed or failed is made up for by the next

declare const Deno: any

async function call(method: string, path: string, body: object) {
    const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    const response = await fetch(`${Deno.env.get('SUPABASE_URL')}${path}`, {
        method,
        headers: {
            apikey: key,
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
    })
    if (!response.ok) {
        throw new Error(`${path}: ${response.status} ${await response.text()}`)
    }
    return response.json()
}

Deno.serve(async () => {
    let removed = 0
    while (true) {
        const names = await call('POST', '/rest/v1/rpc/ownerless_files', {})
        if (!names.length) {
            break
        }
        const gone = await call('DELETE', '/storage/v1/object/media', {
            prefixes: names,
        })
        if (!gone.length) {
            throw new Error(`Could not remove ${names.length} files`)
        }
        removed += gone.length
    }
    return new Response(JSON.stringify({ removed }), {
        headers: { 'Content-Type': 'application/json' },
    })
})
