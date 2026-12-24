#!/usr/bin/env node
// Drives the main in-page and dashboard flows in a real browser.
import fs from 'node:fs'
import http from 'node:http'
import { launchExtension, delay } from './extension-cdp.mjs'

const out = 'tmp/ui-smoke'
fs.mkdirSync(out, { recursive: true })

const server = http.createServer((_, res) => {
    res.setHeader('content-type', 'text/html')
    res.end(`<!doctype html><title>Smoke page</title><article><h1>Smoke page</h1>
<p id="p">The quick brown fox jumps over the lazy dog, repeatedly and with enthusiasm.</p></article>`)
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const pageUrl = `http://127.0.0.1:${server.address().port}/article`

const ext = await launchExtension(process.argv[2] ?? 'extension')
const report = {}

const shadow = (name) =>
    `document.getElementById('memex-${name}-container')?.shadowRoot`
const text = (name) =>
    `(() => { const r = ${shadow(name)}; return r ? [...r.children].filter(c => c.tagName !== 'STYLE').map(c => c.innerText).join('\\n').trim() : '' })()`

try {
    await ext.background.waitFor('Boolean(globalThis.bgModules)', 30000)
    const page = await ext.open(pageUrl, 'page')
    await page.waitFor("document.readyState === 'complete'")
    await delay(5000)
    report.injected = await page.evaluate(
        `[...document.querySelectorAll('[id^="memex-"]')].map(e => e.id)`,
    )

    await page.send('Page.bringToFront')
    await ext.background.evaluate(
        'globalThis.bgModules.inPageUI.showSidebar(), true',
    )
    report.sidebarText = (await page.waitFor(text('sidebar'), 20000))?.slice(0, 600)
    await delay(2000)
    await page.screenshot(`${out}/sidebar.png`)

    // Real input events, so the editor behaves as it does for a person
    const inSidebar = (selector) =>
        `${shadow('sidebar')}?.querySelector(${JSON.stringify(selector)})`
    const click = async (elementExpression) => {
        const point = await page.waitFor(
            `(() => { const e = ${elementExpression}; if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null })()`,
        )
        if (!point) throw new Error(`Nothing to click: ${elementExpression}`)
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
    const storedNotes = () =>
        ext.background.evaluate(
            `globalThis.storageMan.collection('annotations').findObjects({}).then(all => all.map(a => ({ comment: a.comment, pageUrl: a.pageUrl })))`,
        )

    await click(inSidebar('.ProseMirror'))
    await page.send('Input.insertText', { text: 'first smoke note' })
    await delay(500)
    await ctrlEnter()
    await delay(3000)
    report.storedAfterAdd = await storedNotes()
    report.sidebarAfterAdd = (await page.evaluate(text('sidebar'))).slice(0, 600)
    await page.screenshot(`${out}/after-add.png`)

    // Delete the note from the dashboard's own notes sidebar
    {
        const dash = await ext.open(
            `chrome-extension://${ext.extensionId}/options.html#/overview`,
            'dashboard',
        )
        await dash.send('Page.bringToFront')
        await delay(4000)
        const press = async (expression) => {
            const point = await dash.waitFor(
                `(() => { const e = ${expression}; if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null })()`,
            )
            if (!point) throw new Error(`Nothing to click: ${expression}`)
            for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
                await dash.send('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 })
            }
            await delay(1500)
        }
        const leaf = (t, within = 'document') =>
            `[...${within}.querySelectorAll('*')].find(e => e.childElementCount === 0 && e.innerText?.trim() === ${JSON.stringify(t)})`
        const panel = `document.getElementById('memex-annotations-sidebar')`
        // The card's footer appears on hover
        await dash.send('Page.navigate', { url: `chrome-extension://${ext.extensionId}/options.html#/overview` })
        await delay(3000)
        const card = await dash.evaluate(`(() => { const r = ${leaf('Smoke page')}.getBoundingClientRect(); return { x: r.x + 200, y: r.y + r.height / 2 } })()`)
        await dash.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...card })
        await delay(800)
        // The footer label and its "D" shortcut share an element
        await press(
            `[...document.querySelectorAll('*')].filter(e => /^Notes\\s*D?\\s*\\d*$/.test(e.innerText?.trim() ?? '') && e.getBoundingClientRect().height < 60).pop()`,
        )
        await dash.screenshot(`${out}/dash-sidebar.png`)
        await press(leaf('first smoke note', panel))
        await press(`${panel}.querySelector('[icon="trash"]')`)
        await dash.screenshot(`${out}/dash-confirm.png`)
        await press(leaf('Confirm', panel))
        await delay(2000)
        report.storedAfterDashboardDelete = await storedNotes()
        report.dashboardAfterDelete = (await dash.evaluate('document.body.innerText')).slice(0, 500)
        await dash.screenshot(`${out}/dash-deleted.png`)
    }

    // Extension pages: screenshot each so styling can be checked by eye
    report.routes = {}
    const pages = ['popup.html', ...[
        'overview', 'settings', 'import', 'backup', 'blocklist',
        'account', 'betaFeatures', 'feedback', 'changelog',
    ].map((route) => `options.html#/${route}`)]
    for (const target of pages) {
        const label = target.split('/').pop().replace('.html', '')
        const tab = await ext.open(`chrome-extension://${ext.extensionId}/${target}`, label)
        await tab.send('Page.bringToFront')
        await delay(3500)
        report.routes[label] = (await tab.evaluate('document.body.innerText')).trim().slice(0, 100)
        await tab.screenshot(`${out}/${label}.png`)
    }
} catch (error) {
    report.failure = error.stack
} finally {
    report.errors = ext.errors.slice(0, 25).map((e) => ({
        ...e,
        text: String(e.text).slice(0, 500),
    }))
    console.log(JSON.stringify(report, null, 2))
    await ext.close()
    server.close()
}
