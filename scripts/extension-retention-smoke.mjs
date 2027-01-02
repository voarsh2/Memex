#!/usr/bin/env node
// Local copies and "Recent captures": files reach the server, old ones leave
// the device and come back when opened, a second device takes only recent
// ones, and deleting the account leaves everything on the device.
// Needs `npm run build` and a sync server: see docs/browser-testing.md
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import * as drive from './extension-drive.mjs'

const { delay, until } = drive

// Each name gets its own fingerprint: PDF.js takes it from the file's start
const source = fs.readFileSync('src/tests/test.pdf').toString('latin1')
const pdf = (name) =>
    Buffer.from(source.replace('/Title (test)', `/Title (${name})`), 'latin1')
const files = { '/a.pdf': pdf('aaaa'), '/b.pdf': pdf('bbbb') }
const words = 'herons standing very still'
let alive = true
const web = http.createServer((req, res) => {
    const file = files[req.url]
    if (!alive) return res.writeHead(404).end()
    res.writeHead(200, {
        'content-type': file ? 'application/pdf' : 'text/html',
        'cache-control': 'no-store',
        'access-control-allow-origin': '*',
    }).end(
        file ??
            `<!doctype html><title>Checks page</title><p id="p">A paragraph about ${words} in shallow water.</p>`,
    )
})

/** What the device holds, with uploads named after the file they came from */
const held = (on) => () =>
    on.bg.evaluate(`(async () => {
        const locators = await globalThis.storageMan.collection('locators').findObjects({})
        const uploads = locators.filter(l => l.locationScheme === 'upload-storage-v1')
        const persistent = globalThis.persistentStorageManager
        const pdfs = await persistent.collection('pdfFiles').findObjects({})
        const copies = await persistent.collection('pageVersions').findObjects({})
        return {
            pdfs: Object.fromEntries(uploads.map(upload => {
                const from = locators.find(l => l.normalizedUrl === upload.normalizedUrl && l.originalLocation.startsWith('http://127.0.0.1'))
                const file = pdfs.find(f => f.uploadId === upload.location)
                return [from.originalLocation.split('/').pop(), { id: upload.location, address: upload.originalLocation, status: upload.status, size: file?.content?.size ?? null }]
            })),
            copies: copies.map(c => ({ size: c.archive?.size ?? null, pending: c.pending })),
        }
    })()`)

const keepRecentOnly = (on) =>
    on.bg.evaluate(
        `chrome.storage.local.set({ 'pageVersions.pdfRetention': { mode: 'recent', days: 1 }, 'pageVersions.archiveRetention': { mode: 'recent', days: 1 } }).then(() => true)`,
    )

const server = drive.testServer()
const devices = []
let account
try {
    await new Promise((resolve) => web.listen(0, '127.0.0.1', resolve))
    const site = `http://127.0.0.1:${web.address().port}`
    account = await drive.testAccount(server)

    const first = await drive.device(server)
    devices.push(first)
    const onFirst = held(first)
    const savePdf = async (name) => {
        const page = await drive.highlightPdf(first, `${site}/${name}`)
        await until(onFirst, (s) => s.pdfs[name]?.size)
        await page.send('Page.close').catch(() => {})
    }

    await savePdf('a.pdf')
    await first.signIn(account)
    await delay(8000)
    await savePdf('b.pdf')
    const page = await drive.highlightPage(first, `${site}/page.html`, '#p')
    await until(
        onFirst,
        (s) =>
            s.pdfs['a.pdf'].status === 'uploaded' &&
            s.pdfs['b.pdf'].status === 'uploaded' &&
            s.copies.length &&
            s.copies.every((c) => !c.pending),
        150000,
    )
    await page.send('Page.close').catch(() => {})
    assert.equal((await account.files('pdf')).length, 2)
    assert.equal((await account.files('archive')).length, 1)
    console.log('ok uploaded, including what was saved signed out')

    // Made ten days old: a.pdf here and on the server, and the page copy
    const { id, address } = (await onFirst()).pdfs['a.pdf']
    await first.bg.evaluate(`(async () => {
        const old = new Date(Date.now() - 10 * 864e5)
        const persistent = globalThis.persistentStorageManager
        const file = await persistent.collection('pdfFiles').findObject({ uploadId: '${id}' })
        await persistent.collection('pdfFiles').updateObjects({ uploadId: '${id}' }, { capturedAt: old })
        await globalThis.bgModules.pdfBg.local.send('${id}', file.content, +old)
        // As old as the file: a second device goes by this until the file's
        // own record reaches it
        await globalThis.storageMan.collection('locators').updateObjects({ location: '${id}' }, { lastVisited: +old })
        for (const copy of await persistent.collection('pageVersions').findObjects({})) {
            await persistent.collection('pageVersions').updateObjects({ id: copy.id }, { capturedAt: old })
        }
        return true
    })()`)
    await keepRecentOnly(first)
    await until(
        onFirst,
        (s) => s.pdfs['a.pdf'].size === null && s.copies[0].size === null,
    )
    assert.ok((await onFirst()).pdfs['b.pdf'].size, 'recent PDF removed')
    console.log('ok old files removed')

    // With the web gone, both come back from the server
    alive = false
    const reopened = await first.ext.open(
        first.url(`pdfjs/viewer.html?file=${encodeURIComponent(address)}`),
        'reopened',
    )
    assert.ok(
        await reopened.waitFor(
            `document.querySelectorAll('.textLayer span').length`,
            60000,
        ),
        'PDF did not reopen',
    )
    await first.ext.open(
        first.url(
            `snapshot.html#${new URLSearchParams({
                url: `${site}/page.html`,
            })}`,
        ),
        'copy',
    )
    await until(onFirst, (s) => s.pdfs['a.pdf'].size && s.copies[0].size)
    alive = true
    console.log('ok restored when opened')

    const second = await drive.device(server)
    devices.push(second)
    const onSecond = held(second)
    await keepRecentOnly(second)
    await second.signIn(account)
    await until(onSecond, (s) => s.pdfs['b.pdf']?.size, 150000)
    await delay(15000)
    assert.equal((await onSecond()).pdfs['a.pdf'].size, null)
    console.log('ok second device took only the recent PDF')

    const options = await second.ext.open(
        second.url('options.html#/account'),
        'account',
    )
    await drive.click(options, drive.byText('Delete Account'))
    await options.waitFor(
        `!!document.getElementById('delete-account-email')`,
        10000,
    )
    await options.evaluate(
        `(() => { const e = document.getElementById('delete-account-email'); (e.matches('input') ? e : e.querySelector('input')).focus(); return true })()`,
    )
    await options.send('Input.insertText', { text: account.email })
    await delay(500)
    await drive.click(options, drive.byText('Delete my account'))
    await until(
        () => account.canSignIn(),
        (can) => !can,
        120000,
    )
    await delay(5000)
    const kept = await onSecond()
    assert.ok(kept.pdfs['a.pdf'].size && kept.pdfs['b.pdf'].size)
    assert.ok(kept.copies[0].size)
    console.log('ok account deleted, files still on the device')
} finally {
    for (const on of devices) {
        const errors = drive.errorsOf(on)
        if (errors.length) console.log(errors.join('\n'))
        await on.ext.close()
    }
    await account?.remove().catch((error) => console.log(error.message))
    web.closeAllConnections()
    web.close()
}
