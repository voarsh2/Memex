#!/usr/bin/env node
// Real extension PDF sidebar regression: render, close, reopen, save a note.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import { launchExtension, delay } from './extension-cdp.mjs'
import { click } from './extension-drive.mjs'

const out = `tmp/pdf-sidebar-smoke/${new Date().toISOString().replaceAll(':', '-')}`
fs.mkdirSync(out, { recursive: true })
const pdf = fs.readFileSync('src/tests/test.pdf')
const server = http.createServer((_, res) => {
    res.writeHead(200, {
        'content-type': 'application/pdf',
        'access-control-allow-origin': '*',
    }).end(pdf)
})
let ext
let page
const root = `document.getElementById('memex-sidebar-container')?.shadowRoot`
const editor = `${root}?.querySelector('.ProseMirror[contenteditable="true"]')`
try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
    ext = await launchExtension(process.argv[2] ?? 'extension')
    assert.ok(await ext.background.waitFor('Boolean(globalThis.bgModules)', 90000))
    await delay(3000)
    const url = `http://127.0.0.1:${server.address().port}/test.pdf`
    page = await ext.open(
        `chrome-extension://${ext.extensionId}/pdfjs/viewer.html?file=${encodeURIComponent(url)}`,
        'pdf-sidebar',
    )
    assert.ok(await page.waitFor("document.querySelectorAll('.textLayer span').length", 60000))
    await page.send('Page.bringToFront')
    await delay(5000)
    await ext.background.evaluate('globalThis.bgModules.inPageUI.showSidebar(), true')
    assert.ok(await page.waitFor(`Boolean(${editor})`, 30000),
        'PDF notes sidebar reserved space but did not render its editor')
    await page.screenshot(`${out}/opened.png`)
    await click(page, editor)
    await page.send('Input.insertText', { text: 'PDF sidebar regression note' })
    await delay(500)
    for (const type of ['rawKeyDown', 'keyUp']) {
        await page.send('Input.dispatchKeyEvent', {
            type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, modifiers: 2,
        })
    }
    assert.ok(await ext.background.waitFor(
        `globalThis.storageMan.collection('annotations').findObjects({}).then(rows => rows.some(row => row.comment?.includes('PDF sidebar regression note')))`,
        20000,
    ), 'PDF sidebar note was not saved')
    fs.writeFileSync(`${out}/close-controls.json`, JSON.stringify(await page.evaluate(
        `[...document.querySelectorAll('[id^="memex"]')].filter(e => e.shadowRoot).map(e => ({id:e.id, controls:[...e.shadowRoot.querySelectorAll('.MemexIcons')].map(n => n.outerHTML.slice(0,700))}))`,
    ), null, 2))
    await click(page, `[...document.querySelectorAll('[id^="memex"]')].flatMap(e => [...(e.shadowRoot?.querySelectorAll('.MemexIcons') ?? [])]).find(e => /removeX|close/i.test(e.outerHTML) && e.getBoundingClientRect().width)`)
    await delay(500)
    await ext.background.evaluate('globalThis.bgModules.inPageUI.showSidebar(), true')
    assert.ok(await page.waitFor(
        `${root}?.textContent.includes('PDF sidebar regression note')`, 20000,
    ), 'PDF notes did not render after reopening the sidebar')
    await page.screenshot(`${out}/reopened.png`)
    console.log('ok PDF sidebar editor, note save and reopen', out)
} finally {
    await page?.screenshot(`${out}/last-active-page.png`).catch(() => {})
    fs.writeFileSync(`${out}/errors.json`, JSON.stringify(ext?.errors ?? [], null, 2))
    await ext?.close().catch(() => {})
    await new Promise(resolve => server.close(resolve))
}
