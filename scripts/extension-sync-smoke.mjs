#!/usr/bin/env node
// Signing in to a sync server from the built extension, uploading to it, and
// downloading into a second browser profile.
// Needs a local Supabase: see supabase/README.md
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { launchExtension, delay } from './extension-cdp.mjs'

const dbUrl = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres'
const apiUrl = 'http://localhost:54321'
// The publishable key every local Supabase uses
const key =
    process.env.SUPABASE_KEY ?? 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH'
const email = `smoke-${randomUUID()}@memex.test`
const password = randomUUID()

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

// Looks every half second until there is an answer, or time is up
const eventually = async (look, seconds) => {
    let found = await look()
    for (let i = 0; i < seconds * 2 && !found; i++) {
        await delay(500)
        found = await look()
    }
    return found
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
    const click = async (elementExpression) => {
        const point = await page.waitFor(
            `(() => { const e = ${elementExpression}; if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null })()`,
        )
        if (!point) {
            // Say what was on screen, as this has failed only now and then
            await page.screenshot(`${out}/failed.png`).catch(() => {})
            const sidebar = await page.evaluate(text('sidebar')).catch(String)
            throw new Error(
                `Nothing to click: ${elementExpression}\nSidebar showed: ${JSON.stringify(sidebar)}`,
            )
        }
        for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
            await page.send('Input.dispatchMouseEvent', {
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

    const options = await openSettings(ext)
    await options.waitFor(
        "Boolean(document.querySelector('#server-sync-url'))",
        20000,
    )
    await options.send('Page.bringToFront')
    const type = async (field, value) => {
        await options.evaluate(
            `(() => { const e = document.querySelector('#server-sync-${field}'); e.focus(); e.select() })()`,
        )
        await options.send('Input.insertText', { text: value })
    }
    await type('url', apiUrl)
    await type('key', key)
    await options.evaluate(
        "document.querySelector('#server-sync-save > *').click()",
    )
    await options.waitFor(onScreen('Login to Memex'), 20000)

    // The extension's own sign-in screen
    const visible = (text) =>
        `[...document.querySelectorAll('body *')].find(e => e.childElementCount === 0 && e.textContent.trim() === ${JSON.stringify(text)} && e.getBoundingClientRect().width)`
    const press = async (text) => {
        await options.waitFor(`Boolean(${visible(text)})`, 20000)
        await options.evaluate(`${visible(text)}.click(), true`)
        await delay(1000)
    }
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
    await press('Login to Memex')
    await options.screenshot(`${out}/dialog.png`).catch(() => {})
    await fill('E-mail', email)
    await fill('Password', password)
    await fill('Confirm Password', password)
    await fill('Display Name', 'Smoke Test')
    await options.screenshot(`${out}/filled.png`).catch(() => {})
    await press('Sign Up')
    const rows = async (sql) => (await db.query(sql, [email])).rows
    const texts = () =>
        rows(
            'select t.text from page_texts t join auth.users u on u.id = t.user_id where u.email = $1',
        )
    await eventually(async () => (await texts()).length, 60)
    await delay(5000)
    await options.screenshot(`${out}/signed-up.png`).catch(() => {})
    console.log('ok sign-up')

    // The sidebar learns of it without the page being loaded again
    await assertSignedIn(options, 'sidebar still offers sign-in')
    console.log('ok sidebar-signed-in')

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
    await db
        .query('delete from auth.users where email = $1', [email])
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
