// Deletes an account from your Supabase server, with its stored files. Deleting
// the user alone removes their records, but leaves the files behind.
//
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
//       node scripts/delete-account.mjs someone@example.com --yes
//
// Without --yes it only says what it would delete.

const BUCKET = 'media'
const PAGE = 1000

const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env
const [email, confirm] = process.argv.slice(2)
if (!url || !key || !email) {
    console.error(
        'Usage: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/delete-account.mjs <email> [--yes]',
    )
    process.exit(1)
}

async function call(method, path, body) {
    const response = await fetch(url.replace(/\/$/, '') + path, {
        method,
        headers: {
            apikey: key,
            authorization: `Bearer ${key}`,
            'content-type': 'application/json',
        },
        body: body && JSON.stringify(body),
    })
    if (!response.ok) {
        throw new Error(
            `${method} ${path}: ${response.status} ${await response.text()}`,
        )
    }
    return response.json()
}

async function findUser() {
    for (let page = 1; ; page++) {
        const { users } = await call(
            'GET',
            `/auth/v1/admin/users?page=${page}&per_page=${PAGE}`,
        )
        const user = users.find((u) => u.email === email.toLowerCase())
        if (user || users.length < PAGE) {
            return user
        }
    }
}

/** Storage lists one folder at a time; folders have no id */
async function findFiles(folder) {
    const files = []
    for (let offset = 0; ; offset += PAGE) {
        const entries = await call(
            'POST',
            `/storage/v1/object/list/${BUCKET}`,
            {
                prefix: folder,
                limit: PAGE,
                offset,
            },
        )
        for (const entry of entries) {
            const path = `${folder}/${entry.name}`
            files.push(...(entry.id ? [path] : await findFiles(path)))
        }
        if (entries.length < PAGE) {
            return files
        }
    }
}

const user = await findUser()
if (!user) {
    console.error('No such account')
    process.exit(1)
}
const files = await findFiles(user.id)
if (confirm !== '--yes') {
    console.log(
        `Would delete ${email}, its synced records and ${files.length} files. Add --yes to do it.`,
    )
    process.exit(0)
}
// Files first: an interrupted run can then be repeated
for (let at = 0; at < files.length; at += PAGE) {
    await call('DELETE', `/storage/v1/object/${BUCKET}`, {
        prefixes: files.slice(at, at + PAGE),
    })
}
await call('DELETE', `/auth/v1/admin/users/${user.id}`)
console.log(`Deleted ${email}, its synced records and ${files.length} files.`)
