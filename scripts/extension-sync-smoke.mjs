#!/usr/bin/env node
// Signing in to a sync server from the built extension, uploading to it, and
// downloading into a second browser profile.
// Needs a local Supabase: see supabase/README.md
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import { randomUUID } from 'node:crypto'
import { preview } from 'vite'
import pg from 'pg'
import { launchExtension, delay } from './extension-cdp.mjs'

const dbUrl = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres'
const apiUrl = 'http://localhost:54321'
// The publishable key every local Supabase uses
const key =
    process.env.SUPABASE_KEY ?? 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH'
const email = `smoke-${randomUUID()}@memex.test`
const password = randomUUID()
const otherEmail = `smoke-other-${randomUUID()}@memex.test`

const db = new pg.Client({ connectionString: dbUrl })
const out = 'tmp/sync-smoke'

const png =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWMjgAAAAABJRU5ErkJggg=='
const picture = `<p>picture <img src="data:image/png;base64,${png}"></p>`

const server = http.createServer((req, res) => {
    if (req.url === '/favicon.ico') {
        res.setHeader('content-type', 'image/png')
        return res.end(Buffer.from(png, 'base64'))
    }
    res.setHeader('content-type', 'text/html')
    res.end(`<!doctype html><title>Smoke page</title><article><h1>Smoke page</h1>
<p id="p">The quick brown fox jumps over the lazy dog, repeatedly and with enthusiasm.</p></article>`)
})

const build = process.argv[2] ?? 'extension'
let pageUrl
let ext
let second
let webApp

// Looks every half second until there is an answer, or time is up
const eventually = async (look, seconds) => {
    let found = await look()
    for (let i = 0; i < seconds * 2 && !found; i++) {
        await delay(500)
        found = await look()
    }
    return found
}
const removeFiles = async () => {
    const { rows } = await db.query(
        "select o.name from storage.objects o join auth.users u on o.name like u.id::text || '/%' where u.email = $1",
        [email],
    )
    if (!rows.length) {
        return
    }
    const call = async (method, path, headers, body) => {
        const response = await fetch(apiUrl + path, {
            method,
            headers: {
                apikey: key,
                'content-type': 'application/json',
                ...headers,
            },
            body: JSON.stringify(body),
        })
        assert.ok(response.ok, `${method} ${path}: ${response.status}`)
        return response.json()
    }
    const { access_token } = await call(
        'POST',
        '/auth/v1/token?grant_type=password',
        {},
        { email, password },
    )
    await call(
        'DELETE',
        '/storage/v1/object/media',
        { authorization: `Bearer ${access_token}` },
        { prefixes: rows.map((row) => row.name) },
    )
}
const api = async (path, body, token) => {
    const response = await fetch(apiUrl + path, {
        method: 'POST',
        headers: {
            apikey: key,
            'content-type': 'application/json',
            ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
    })
    const answer = await response.text()
    assert.ok(response.ok, `${path}: ${response.status} ${answer}`)
    return answer ? JSON.parse(answer) : null
}
/** A second person, with a public space holding the page and a note on it */
const someoneElsesSpace = async (page) => {
    const { access_token: token } = await api('/auth/v1/signup', {
        email: otherEmail,
        password,
    })
    const device = randomUUID()
    await api('/rest/v1/rpc/register_device', { p_device: device }, token)
    const listId = `sharedList-${randomUUID()}`
    let sequence = 0
    const save = (records) =>
        api(
            '/rest/v1/rpc/sync_push',
            {
                p_device: device,
                p_schema_version: '2026-12-24',
                p_changes: records.map(([collection, k, value]) => ({
                    sequence: ++sequence,
                    collection,
                    key: k,
                    operation: 'put',
                    value,
                    changedWhen: Date.now(),
                })),
            },
            token,
        )
    const addPage = (url, fullUrl, title) =>
        save([
            ['pages', url, { url, fullUrl, fullTitle: title }],
            ['pageListEntries', [7, url], { listId: 7, pageUrl: url, fullUrl }],
        ])
    await save([['customLists', 7, { id: 7, name: 'Their space' }]])
    await addPage(page.url, page.fullUrl, 'Smoke page')
    const note = `${page.url}/#1`
    await save([
        [
            'annotations',
            note,
            { url: note, pageUrl: page.url, comment: 'their thought' },
        ],
        [
            'sharedAnnotationMetadata',
            note,
            { localId: note, remoteId: `sharedAnnotation-${randomUUID()}` },
        ],
        [
            'annotationPrivacyLevels',
            [note],
            { annotation: note, privacyLevel: 200 },
        ],
        [
            'sharedListMetadata',
            7,
            { localId: 7, remoteId: listId, private: false },
        ],
    ])
    // What the space held when shared is copied when asked, as the apps ask
    await api('/rest/v1/rpc/share_continue', {}, token)
    const invite = () =>
        api(
            '/rest/v1/rpc/create_list_key',
            { p_list: listId, p_role: 800 },
            token,
        )
    const read = () =>
        api('/rest/v1/rpc/get_shared_list', { p_list: listId }, token)
    return { listId, addPage, invite, read }
}
const start = async (extension) =>
    extension.background.waitFor('Boolean(globalThis.bgModules)', 30000)
const onScreen = (words) =>
    `document.body.innerText.includes(${JSON.stringify(words)})`
const openSettings = (extension) =>
    extension.open(
        `chrome-extension://${extension.extensionId}/options.html#/settings`,
        'options',
    )
/** The account menu, which every settings page shows, offers to log out */
const assertSignedIn = async (tab, message) => {
    const menu = onScreen('Logout from Memex')
    await tab.waitFor(menu, 30000).catch(() => {})
    assert.ok(await tab.evaluate(menu), message)
}

const shadow = (name) =>
    `document.getElementById('memex-${name}-container')?.shadowRoot`
const text = (name) =>
    `(() => { const r = ${shadow(name)}; return r ? [...r.children].filter(c => c.tagName !== 'STYLE').map(c => c.innerText).join('\\n').trim() : '' })()`

try {
    await db.connect()
    // A forwarded port may not pass the close on, leaving the server to hold it
    await db.query("set idle_session_timeout = '5min'")
    fs.mkdirSync(out, { recursive: true })
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    pageUrl = `http://127.0.0.1:${server.address().port}/article`
    ext = await launchExtension(build)

    // Fails here if startup broke
    await start(ext)
    // The tab opened on install would otherwise take over from the page later
    await ext.background.waitFor(
        "chrome.tabs.query({}).then((tabs) => tabs.some((t) => (t.pendingUrl || t.url).includes('options.html#/account')))",
        30000,
    )
    const page = await ext.open(pageUrl, 'page')
    await page.waitFor("document.readyState === 'complete'")
    await page.send('Page.bringToFront')
    await ext.background.evaluate(
        'globalThis.bgModules.inPageUI.showSidebar(), true',
    )
    await page.waitFor(text('sidebar'), 20000)
    // Real input events, so the editor behaves as it does for a person
    const inSidebar = (selector) =>
        `${shadow('sidebar')}?.querySelector(${JSON.stringify(selector)})`
    const click = async (
        elementExpression,
        events = ['mouseMoved', 'mousePressed', 'mouseReleased'],
        on = page,
    ) => {
        // Once it has stopped moving and is what is under the pointer: a click
        // on something sliding in lands on the page, which closes the sidebar
        const point = await on.waitFor(
            `(() => { const e = ${elementExpression}; if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); const at = r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; const hit = at && e.getRootNode().elementFromPoint(at.x, at.y); const before = e.lastAt; e.lastAt = at && JSON.stringify(at); return hit && (e.contains(hit) || hit.contains(e)) && e.lastAt === before ? at : null })()`,
        )
        if (!point) {
            // Say what was on screen, as this has failed only now and then
            await on.screenshot(`${out}/failed.png`).catch(() => {})
            const sidebar = await page.evaluate(text('sidebar')).catch(String)
            const why = await on
                .evaluate(
                    `(() => { const e = ${elementExpression}; const r = e?.getBoundingClientRect(); const hit = r && e.getRootNode().elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return JSON.stringify({ visibility: document.visibilityState, window: [innerWidth, innerHeight], target: r && [r.x, r.y, r.width, r.height], under: hit && (hit.tagName + ' ' + (hit.id || hit.textContent.slice(0, 40))) }) })()`,
                )
                .catch(String)
            console.log('Why nothing to click:', why)
            throw new Error(
                `Nothing to click: ${elementExpression}\nSidebar showed: ${JSON.stringify(sidebar)}`,
            )
        }
        for (const type of events) {
            await on.send('Input.dispatchMouseEvent', {
                type,
                ...point,
                button: 'left',
                clickCount: 1,
            })
        }
    }
    const ctrlEnter = async () => {
        for (const type of ['rawKeyDown', 'keyUp']) {
            await page.send('Input.dispatchKeyEvent', {
                type,
                key: 'Enter',
                code: 'Enter',
                windowsVirtualKeyCode: 13,
                modifiers: 2,
            })
        }
    }
    await click(inSidebar('.ProseMirror'))
    await page.send('Input.insertText', { text: 'note to upload' })
    await delay(500)
    await ctrlEnter()
    await delay(3000)

    // The server is set up, and signed in to, on My Account
    const options = await ext.open(
        `chrome-extension://${ext.extensionId}/options.html#/account`,
        'options',
    )
    await options.send('Page.bringToFront')
    const saveServer = async (fields) => {
        await options.waitFor(
            // Locked until the saved settings have loaded
            "Boolean(document.querySelector('#server-sync-url:not([disabled])'))",
            20000,
        )
        for (const [field, value] of Object.entries(fields)) {
            await options.evaluate(
                `(() => { const e = document.querySelector('#server-sync-${field}'); e.focus(); e.select() })()`,
            )
            await options.send('Input.insertText', { text: value })
        }
        await options.evaluate(
            "document.querySelector('#server-sync-save > *').click()",
        )
    }
    // Without a web app, so that the extension shows its own form
    await saveServer({ url: apiUrl, key })
    const fill = async (placeholder, value) => {
        await options.waitFor(
            `Boolean(document.querySelector('input[placeholder="${placeholder}"]'))`,
            20000,
        )
        await options.evaluate(
            `document.querySelector('input[placeholder="${placeholder}"]').focus()`,
        )
        await options.send('Input.insertText', { text: value })
        await delay(300)
    }
    await fill('E-mail', email)
    await fill('Password', password)
    await fill('Confirm Password', password)
    await fill('Display Name', 'Smoke Test')
    await options.screenshot(`${out}/filled.png`).catch(() => {})
    const signUp = `[...document.querySelectorAll('body *')].find(e => e.childElementCount === 0 && e.textContent.trim() === 'Sign Up' && e.getBoundingClientRect().width)`
    await options.waitFor(`Boolean(${signUp})`, 20000)
    await options.evaluate(`${signUp}.click(), true`)
    const rows = async (sql) => (await db.query(sql, [email])).rows
    const texts = () =>
        rows(
            'select t.text from page_texts t join auth.users u on u.id = t.user_id where u.email = $1',
        )
    // Waits for what is checked below to have arrived, however long it takes
    await eventually(async () => {
        const { rows: found } = await db.query(
            'select distinct r.collection from records r join auth.users u on u.id = r.user_id where u.email = $1',
            [email],
        )
        const has = (name) => found.some((r) => r.collection === name)
        return has('pages') && has('annotations') && (await texts()).length
    }, 60)
    await options.screenshot(`${out}/signed-up.png`).catch(() => {})
    console.log('ok sign-up')

    // The sidebar learns of it without the page being loaded again
    await assertSignedIn(options, 'sidebar still offers sign-in')
    console.log('ok sidebar-signed-in')

    // Shared links lead to the web app, set up once signed in
    await saveServer({ weburl: 'http://memex-web.test:5199/' })
    assert.ok(
        await eventually(
            () =>
                ext.background.evaluate(
                    "chrome.storage.local.get('@Sync-server').then((s) => Boolean(s['@Sync-server'].server.webUrl))",
                ),
            20,
        ),
        'web app address not saved',
    )

    const records = () =>
        rows(
            'select r.collection, r.deleted, r.data from records r join auth.users u on u.id = r.user_id where u.email = $1',
        )
    const uploaded = await records()
    const of = (collection) =>
        uploaded.filter((r) => r.collection === collection)
    assert.equal(of('pages').length, 1, 'page not uploaded')
    assert.equal(of('pages')[0].data.fullUrl, pageUrl)
    assert.ok(
        !('text' in of('pages')[0].data),
        'page text went with the record',
    )
    assert.equal(of('annotations').length, 1, 'note not uploaded')
    assert.match(of('annotations')[0].data.comment, /note to upload/)
    const [uploadedText] = await texts()
    assert.match(uploadedText?.text ?? '', /lazy dog/, 'page text not uploaded')
    console.log(
        'ok first-upload',
        [...new Set(uploaded.map((r) => r.collection))].sort().join(','),
    )

    // A space and the note are shared, as their share buttons do
    const shared = await ext.background.evaluate(`(async () => {
        const { customLists, contentSharing } = globalThis.bgModules
        const { localListId, remoteListId, links } = await customLists.createCustomList({ name: 'Smoke space' })
        await customLists.insertPageToList({ id: localListId, url: ${JSON.stringify(pageUrl)}, skipPageIndexing: true, suppressVisitCreation: true })
        const [note] = await globalThis.storageMan.collection('annotations').findObjects({})
        const { remoteId } = await contentSharing.shareAnnotation({ annotationUrl: note.url, shareToParentPageLists: true })
        return { list: remoteListId, note: String(remoteId), link: links[0].link }
    })()`)
    const read = async (name, id) =>
        (await db.query(`select public.${name}($1) as found`, [id])).rows[0]
            .found
    const sharedNote = await eventually(
        () => read('get_shared_note', shared.note),
        30,
    )
    assert.match(sharedNote?.note.comment ?? '', /note to upload/)
    const expected = { id: shared.list, private: true, pages: 1, notes: 1 }
    let sharedList
    await eventually(async () => {
        ;[sharedList] = await rows(
            'select l.id, l.private, (select count(*)::int from shared_list_entries e where e.list_id = l.id) as pages, (select count(*)::int from shared_annotation_list_entries n where n.list_id = l.id) as notes from shared_lists l join auth.users u on u.id = l.creator where u.email = $1',
        )
        return sharedList?.pages && sharedList?.notes
    }, 30)
    if (JSON.stringify(sharedList) !== JSON.stringify(expected)) {
        console.log(
            await rows(
                "select r.collection, r.key, r.data from records r join auth.users u on u.id = r.user_id where u.email = $1 and r.collection in ('customLists', 'sharedListMetadata', 'pageListEntries', 'annotListEntries', 'sharedAnnotationMetadata', 'annotationPrivacyLevels')",
            ),
        )
    }
    assert.deepEqual(sharedList, expected)
    assert.equal(shared.link, `http://memex-web.test:5199/c/${shared.list}`)
    console.log('ok shared')

    // A reply made elsewhere reaches the extension, and its own reach the server
    await db.query(
        "insert into public.conversation_replies (annotation_id, local_id, page_creator, creator, content) select id, local_id, creator, creator, 'from the web' from public.shared_annotations where id = $1",
        [shared.note],
    )
    const replied = await ext.background.evaluate(`(async () => {
        const conversations = globalThis.bgModules.contentConversations.remoteFunctions
        const sharedAnnotationReference = { type: 'shared-annotation-reference', id: ${JSON.stringify(shared.note)} }
        const { status } = await conversations.submitReply({
            annotationReference: sharedAnnotationReference,
            normalizedPageUrl: 'unused',
            pageCreatorReference: { type: 'user-reference', id: 'unused' },
            sharedListReference: null,
            reply: { content: 'from the extension' },
        })
        const replies = await conversations.getRepliesBySharedAnnotation({ sharedAnnotationReference, sharedListReference: null })
        return { status, replies: replies.map((r) => r.reply.content) }
    })()`)
    assert.deepEqual(replied, {
        status: 'success',
        replies: ['from the web', 'from the extension'],
    })
    console.log('ok replies')

    const displayName = await ext.background.evaluate(`(async () => {
        const auth = globalThis.bgModules.auth.remoteFunctions
        await auth.updateUserProfile({ displayName: 'Smoke Tester' })
        return (await auth.getUserProfile()).displayName
    })()`)
    assert.equal(displayName, 'Smoke Tester')
    const named = await db.query(
        'select p.display_name from public.profiles p join public.shared_annotations n on n.creator = p.user_id where n.id = $1',
        [shared.note],
    )
    assert.deepEqual(named.rows, [{ display_name: 'Smoke Tester' }])
    console.log('ok profile')

    // The same in the sidebar: a shared space opens, its replies name their
    // author, and one of them can be deleted
    await page.send('Page.bringToFront')
    await page.send('Page.reload')
    await page.waitFor("document.readyState === 'complete'")
    await ext.background.evaluate(
        'globalThis.bgModules.inPageUI.showSidebar(), true',
    )
    const byText = (words) =>
        `[...${shadow('sidebar')}.querySelectorAll('*')].reverse().find(e => e.textContent.trim() === ${JSON.stringify(words)} && e.getBoundingClientRect().width)`
    const hover = (words) => click(byText(words), ['mouseMoved'])
    const see = async (words) => {
        const found = await page.waitFor(
            `${JSON.stringify(words)}.every(w => ${text('sidebar')}.includes(w))`,
            20000,
        )
        if (!found) {
            await page.screenshot(`${out}/failed.png`).catch(() => {})
            console.log(await page.evaluate(text('sidebar')).catch(String))
        }
        assert.ok(found, `the sidebar never showed: ${words}`)
    }
    const testId = (id) => inSidebar(`[data-testid="${id}"]`)
    await see(['note to upload'])
    await click(byText('By Spaces'))
    await click(byText('Smoke space'))
    await hover('note to upload')
    await click(byText('Replies'))
    await see(['from the web', 'from the extension', 'Smoke Tester'])
    await hover('from the web')
    await click(`${testId('reply-owner-buttons')}?.lastElementChild`)
    await click(testId('confirm-delete-btn'))
    const remaining = await eventually(async () => {
        const { rows: found } = await db.query(
            'select content from public.conversation_replies where annotation_id = $1',
            [shared.note],
        )
        return found.length === 1 && found
    }, 20)
    assert.deepEqual(remaining, [{ content: 'from the extension' }])
    console.log('ok sidebar-replies')

    // Following another's space, as the web app's button does: it reaches the
    // device by itself, and shows beside the page it holds
    const others = await someoneElsesSpace(of('pages')[0].data)
    const { access_token } = await api('/auth/v1/token?grant_type=password', {
        email,
        password,
    })
    await api(
        '/rest/v1/rpc/follow_list',
        { p_list: others.listId, p_follow: true },
        access_token,
    )
    const held = (collection) =>
        ext.background.evaluate(
            `globalThis.storageMan.collection('${collection}').findObjects({})`,
        )
    await eventually(async () => (await held('followedListEntry')).length, 30)
    assert.deepEqual(
        (await held('followedList')).map((l) => [l.sharedList, l.name]),
        [[others.listId, 'Their space']],
    )
    assert.equal(
        (await held('followedListEntry'))[0].hasAnnotationsFromOthers,
        true,
    )
    await page.send('Page.reload')
    await page.waitFor("document.readyState === 'complete'")
    await ext.background.evaluate(
        'globalThis.bgModules.inPageUI.showSidebar(), true',
    )
    await see(['note to upload'])
    await click(byText('By Spaces'))
    await delay(4000)
    await page.screenshot(`${out}/followed.png`)
    await click(byText('Their space'))
    await see(['their thought'])
    console.log('ok followed-space')

    // Something new there is noticed
    await others.addPage(
        'example.com/new',
        'https://example.com/new',
        'Something new',
    )
    await eventually(
        async () => (await held('followedListEntry')).length > 1,
        30,
    )
    assert.equal((await held('followedListEntry')).length, 2)
    assert.equal(
        await ext.background.evaluate(
            'globalThis.bgModules.activityIndicator.checkActivityStatus()',
        ),
        'has-unseen',
    )
    console.log('ok notified')

    // Invited to add to it, as opening the link in the web app does: it becomes
    // a space of one's own, and a page put there reaches the owner's
    assert.equal(
        await api(
            '/rest/v1/rpc/accept_list_key',
            { p_list: others.listId, p_key: await others.invite() },
            access_token,
        ),
        true,
    )
    const joined = async () =>
        (await held('sharedListMetadata')).find(
            (m) => m.remoteId === others.listId,
        )
    await eventually(joined, 30)
    const { localId } = await joined()
    const contributed = pageUrl.replace('/article', '/contributed')
    await ext.background.evaluate(
        `globalThis.bgModules.customLists.insertPageToList({ id: ${localId}, url: ${JSON.stringify(contributed)}, indexUrl: ${JSON.stringify(contributed)} })`,
    )
    await eventually(
        async () =>
            (await others.read()).entries.some((e) =>
                e.originalUrl.endsWith('/contributed'),
            ),
        60,
    )
    await page.send('Page.reload')
    await page.waitFor("document.readyState === 'complete'")
    await ext.background.evaluate(
        'globalThis.bgModules.inPageUI.showSidebar(), true',
    )
    await delay(2000)
    await click(byText('By Spaces'))
    await see(['Joined Spaces', 'Their space'])
    await delay(2000)
    await page.screenshot(`${out}/joined.png`)
    console.log('ok invited')

    // The other way about, through the web app: the owner's link from the
    // extension, opened by someone signed out, who joins, replies and adds
    const { links } = await ext.background.evaluate(
        `globalThis.bgModules.contentSharing.getExistingKeyLinksForList({ listReference: { type: 'shared-list-reference', id: ${JSON.stringify(shared.list)} } })`,
    )
    const link = new URL(links.find((l) => l.roleID === 800).link)
    webApp = await preview({
        configFile: 'web/vite.config.ts',
        preview: { port: 0 },
        logLevel: 'error',
    })
    const origin = new URL(webApp.resolvedUrls.local[0]).origin
    const web = await ext.open(origin + link.pathname + link.search, 'web')
    const shows = async (words) => {
        const found = await web.waitFor(
            `document.body.innerText.includes(${JSON.stringify(words)})`,
            30000,
        )
        if (!found) {
            await web.screenshot(`${out}/failed.png`).catch(() => {})
        }
        assert.ok(found, `the web app never showed: ${words}`)
    }
    const onWeb = (words) =>
        `[...document.querySelectorAll('*')].reverse().find(e => e.textContent.trim() === ${JSON.stringify(words)} && e.getBoundingClientRect().width)`
    const tap = (element, events) => click(element, events, web)
    const typeIn = async (element, words) => {
        await tap(element)
        await web.send('Input.insertText', { text: words })
    }
    await web.send('Page.bringToFront')
    await shows("You've been invited to Smoke space")
    await tap(onWeb('Log in'))
    await web.waitFor(
        `!document.querySelector('input[placeholder="Display Name"]')`,
    )
    await typeIn(`document.querySelector('input[type="email"]')`, otherEmail)
    await typeIn(`document.querySelector('input[type="password"]')`, password)
    await tap(onWeb('Log in'))
    await tap(onWeb('Accept invite and go to Space \u2192'))
    await shows('Contributor')
    await tap(onWeb('Notes'))
    await shows('note to upload')
    await tap(
        `[...document.querySelectorAll('p')].find(e => e.textContent.includes('note to upload'))`,
        ['mouseMoved'],
    )
    // Those already there show, with room for another
    await tap(onWeb('Replies'))
    await shows('from the extension')
    await typeIn(
        `[...document.querySelectorAll('[contenteditable="true"]')].at(-1)`,
        'reply from the friend',
    )
    // The editor takes in what is typed before it can be sent
    await delay(500)
    for (const type of ['rawKeyDown', 'keyUp']) {
        await web.send('Input.dispatchKeyEvent', {
            type,
            key: 'Enter',
            code: 'Enter',
            windowsVirtualKeyCode: 13,
            modifiers: 2,
        })
    }
    await tap(onWeb('Add Links'))
    await typeIn(
        `document.querySelector('input[placeholder^="Paste any text"], textarea[placeholder^="Paste any text"]')`,
        'https://example.com/from-friend',
    )
    await tap(onWeb('Import Links'))
    await shows('example.com/from-friend')
    await web.screenshot(`${out}/web-contributor.png`)
    console.log('ok web-invite')

    // Both reach the owner, whose space is private to those in it
    const asOwner = (name, params) =>
        api(`/rest/v1/rpc/${name}`, params, access_token)
    await eventually(
        async () =>
            (
                await asOwner('get_shared_note', { p_note: shared.note })
            )?.replies?.some((r) => r.content === 'reply from the friend'),
        30,
    )
    assert.ok(
        (
            await asOwner('get_shared_list', { p_list: shared.list })
        ).entries.some((e) => e.normalizedUrl === 'example.com/from-friend'),
        "the friend's page is not in the owner's space",
    )
    await page.send('Page.bringToFront')
    await page.send('Page.reload')
    await page.waitFor("document.readyState === 'complete'")
    await ext.background.evaluate(
        'globalThis.bgModules.inPageUI.showSidebar(), true',
    )
    await see(['note to upload'])
    await delay(2000)
    await click(byText('By Spaces'))
    await click(byText('Smoke space'))
    await hover('note to upload')
    await click(byText('Replies'))
    await see(['reply from the friend'])
    await page.screenshot(`${out}/owner-sees.png`)
    console.log('ok owner-sees-reply')
    // Told, not yet asserted: whether the owner's library lists the page
    console.log(
        "owner's library has the friend's page:",
        (await held('pageListEntries')).some(
            (e) => e.pageUrl === 'example.com/from-friend',
        ),
    )

    // A picture in a note stays inside its text
    await ext.background.evaluate(
        `(async () => { const c = globalThis.storageMan.collection('annotations'); for (const a of await c.findObjects({})) await c.updateOneObject({ url: a.url }, { comment: a.comment + ${JSON.stringify(picture)} }) })()`,
    )
    await delay(3000)

    // No icon is picked up for this page, so one is added, then the page saved
    // again, as happens on a later visit
    await ext.background.evaluate(`(async () => {
        const storage = globalThis.storageMan
        const [page] = await storage.collection('pages').findObjects({})
        const icon = await (await fetch('data:image/png;base64,${png}')).blob()
        await storage.collection('favIcons').createObject({ hostname: page.hostname, favIcon: icon })
        await storage.collection('pages').updateOneObject({ url: page.url }, { fullTitle: page.fullTitle })
    })()`)
    await delay(5000)

    // Another device signs in to the same account
    second = await launchExtension(build)
    await start(second)
    await delay(5000)
    await second.background.evaluate(`(async () => {
        await chrome.storage.local.set({ '@Sync-server': { server: ${JSON.stringify({ url: apiUrl, key })} } })
        await globalThis.bgModules.auth.remoteFunctions.loginWithEmailPassword(${JSON.stringify({ email, password })})
    })()`)
    const downloaded = (collection) =>
        second.background.evaluate(
            `globalThis.storageMan.collection('${collection}').findObjects({})`,
        )
    const until = async (collection, ready) => {
        const found = await eventually(async () => {
            const found = await downloaded(collection)
            return ready(found) && found
        }, 30)
        assert.ok(found, `second device: ${collection} never arrived`)
        return found
    }
    const [copy] = await until('annotations', (found) => found.length)
    assert.match(copy.comment, /note to upload/)
    const [copiedPage] = await until('pages', (found) => found.length)
    assert.match(copiedPage.text ?? '', /lazy dog/, 'page text not downloaded')
    assert.ok(copy.comment.includes(png), 'picture in note not downloaded')
    console.log('ok download')
    await until('favIcons', (found) => found.length)
    console.log('ok site-icon')

    // The saved page itself, which goes to file storage
    let html = ''
    await eventually(async () => {
        const [saved] = await second.background.evaluate(
            "globalThis.persistentStorageManager.collection('docContent').findObjects({})",
        )
        html = saved?.content ?? ''
        return html.includes('lazy dog')
    }, 30)
    assert.match(html, /<p id="p">.*lazy dog/s, 'saved page not downloaded')
    const files = () =>
        rows(
            "select o.name from storage.objects o join auth.users u on o.name like u.id::text || '/%' where u.email = $1",
        )
    // Each is named <user>/<kind>/<id>
    const fileKinds = async () =>
        (await files()).map((file) => file.name.split('/')[1]).sort()
    // The archive is the copy of the page taken for the note
    assert.deepEqual(await fileKinds(), ['archive', 'favIcon', 'htmlBody'])
    console.log('ok saved-page')

    // A change made after sign-in: the note is deleted
    await ext.background.evaluate(
        `(async () => { const c = globalThis.storageMan.collection('annotations'); for (const a of await c.findObjects({})) await c.deleteOneObject({ url: a.url }) })()`,
    )
    await delay(5000)
    const note = (await records()).find((r) => r.collection === 'annotations')
    assert.deepEqual(
        [note.deleted, note.data],
        [true, null],
        'deletion not uploaded',
    )
    const history = await rows(
        'select h.data from record_history h join auth.users u on u.id = h.user_id where u.email = $1',
    )
    assert.match(history[0]?.data.comment ?? '', /note to upload/)
    console.log('ok deletion')

    // Nothing asks the second device to look: it is told
    await until('annotations', (found) => !found.length)
    console.log('ok deletion-downloaded')

    // A PDF sent by one device can be fetched by the other through a link
    const pdfs = 'globalThis.bgModules.pdfBg.deps.pdfUploads'
    const sent = await ext.background.evaluate(`(async () => {
        const { token } = await ${pdfs}.getUploadToken({ uploadId: 'smoke-pdf' })
        return ${pdfs}.uploadPdfContent({ token, content: new Blob(['%PDF smoke'], { type: 'application/pdf' }) })
    })()`)
    assert.equal(sent.error, null)
    const fetched = await second.background.evaluate(`(async () => {
        const { url } = await ${pdfs}.getDownloadToken({ uploadId: 'smoke-pdf' })
        return (await fetch(url)).text()
    })()`)
    assert.equal(fetched, '%PDF smoke')
    console.log('ok pdf')

    // Deleting the page removes its file too
    await ext.background.evaluate(
        "globalThis.storageMan.collection('pages').deleteObjects({})",
    )
    await eventually(async () => (await files()).length <= 2, 20)
    assert.deepEqual(
        await fileKinds(),
        ['favIcon', 'pdf'],
        'file of a deleted page kept',
    )
    console.log('ok page-file-removed')

    await options.evaluate("location.hash = '#/settings'; location.reload()")
    await options.waitFor(onScreen('Signed in as'), 20000)
    const state = await ext.background.evaluate(
        `(async () => ({ queued: await globalThis.storageMan.collection('personalCloudAction').countObjects({}), error: (await chrome.storage.local.get('@Sync-server'))['@Sync-server'].error ?? null }))()`,
    )
    assert.deepEqual(state, { queued: 0, error: null })
    await assertSignedIn(options, 'account menu missing')
    await options.screenshot(`${out}/signed-in.png`).catch(() => {})
    console.log('ok queue-empty')

    // "Sync now" with nothing to do still tells the menu what is pending
    await options.evaluate(
        "window.__stats = null; chrome.runtime.onMessage.addListener((m) => { if (m.__REMOTE_EVENT_TYPE__ === 'personalCloud') window.__stats = m.data.stats }), true",
    )
    await ext.background.evaluate(
        'globalThis.bgModules.personalCloud.invokeSyncDownload()',
    )
    await options.waitFor(
        'window.__stats?.pendingUploads === 0 && window.__stats?.pendingDownloads === 0',
        20000,
    )
    assert.ok(
        await options.evaluate('Boolean(window.__stats)'),
        'sync menu left waiting',
    )
    console.log('ok sync-counts')

    // The browser is restarted, already signed in and with data saved. The
    // device ID is taken away first, as one real profile seemed to lose it
    await ext.background.evaluate(
        "chrome.storage.local.remove('personalCloud.deviceId')",
    )
    const { profile } = ext
    await ext.close({ keepProfile: true })
    ext = await launchExtension(build, { profile })
    await start(ext)
    await delay(8000)
    await ext.background.evaluate(
        "globalThis.storageMan.collection('customLists').createObject({ id: 424242, name: 'after restart', searchableName: 'after restart', nameTerms: ['after', 'restart'], isDeletable: true, isNestable: true, createdAt: new Date() })",
    )
    const arrived = async () =>
        (await records()).some((r) => r.data?.name === 'after restart')
    assert.ok(
        await eventually(arrived, 20),
        'a change after restarting was not uploaded',
    )
    // Files follow their records, so give the queue time to empty
    await ext.background
        .waitFor(
            'globalThis.bgModules.personalCloud.actionQueue.pendingActionCount === 0',
            30000,
        )
        .catch(() => {})
    const after = await ext.background.evaluate(
        '({ deviceId: globalThis.bgModules.personalCloud.deviceId ?? null, pending: globalThis.bgModules.personalCloud.actionQueue.pendingActionCount })',
    )
    assert.ok(after.deviceId, 'no device ID after restarting')
    assert.equal(after.pending, 0, 'queue stuck after restarting')
    await assertSignedIn(
        await openSettings(ext),
        'sidebar not signed in after restarting',
    )
    console.log('ok restart')
} finally {
    await webApp?.close()
    // Deleting the account leaves its files behind, so it removes them first
    await removeFiles().catch((error) =>
        console.log('Test files left behind:', error.message),
    )
    await db
        .query('delete from auth.users where email in ($1, $2)', [
            email,
            otherEmail,
        ])
        .catch(() => {})
    await db.end().catch(() => {})

    const reportErrors = (extension, prefix, limit, maxLength) => {
        const errors = extension?.errors
        if (!errors?.length) {
            return
        }
        console.log(
            errors
                .map(
                    (e) =>
                        `${prefix}${e.where} ${e.kind} ${String(e.text).slice(0, maxLength)}`,
                )
                .slice(0, limit)
                .join('\n'),
        )
    }
    reportErrors(ext, 'ERR ', 6, 400)
    reportErrors(second, 'SECOND ', 8, 1200)

    await Promise.all(
        [ext, second].map(async (extension) => {
            try {
                await extension?.close()
            } catch {}
        }),
    )
    if (server.listening) {
        await new Promise((resolve) => server.close(resolve))
    }
}
