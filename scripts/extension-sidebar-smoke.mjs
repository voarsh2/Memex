#!/usr/bin/env node
// Editing, closing, reopening and deleting a note in the in-page sidebar.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import { launchExtension, delay } from './extension-cdp.mjs'

const out = 'tmp/sidebar-smoke'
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
    const storedNotes = () =>
        ext.background.evaluate(
            `globalThis.storageMan.collection('annotations').findObjects({}).then(all => all.map(a => ({ comment: a.comment.replace(/<[^>]+>/g, ''), pageUrl: a.pageUrl })))`,
        )

    await click(inSidebar('.ProseMirror'))
    await page.send('Input.insertText', { text: 'first smoke note' })
    await delay(500)
    await ctrlEnter()
    await delay(3000)
    report.storedAfterAdd = await storedNotes()
    report.sidebarAfterAdd = (await page.evaluate(text('sidebar'))).slice(0, 600)
    await page.screenshot(`${out}/after-add.png`)


    // Words that only appear in the page's body, so this fails if it's saved
    // without its text
    const found = await ext.background.evaluate(
        `globalThis.bgModules.search.unifiedSearch({ query: 'lazy dog', fromWhen: 0, untilWhen: 0, skip: 0, limit: 10, filterByDomains: [], filterByListIds: [], matchNotes: true, matchPageText: true, matchHighlights: true, matchPageTitleUrl: true }).then(r => r.docs.map(d => d.fullUrl))`,
    )
    assert.deepEqual(found, [pageUrl], 'body text is not searchable')
    console.log('ok body-search')

    // Selecting text and pressing the popup's highlight button saves it
    const para = await page.evaluate(`(() => { const r = document.getElementById('p').getBoundingClientRect(); return { x: r.x, y: r.y + r.height / 2 } })()`)
    const drag = (type, x) => page.send('Input.dispatchMouseEvent', { type, x, y: para.y, button: 'left', buttons: 1, clickCount: 1 })
    await drag('mousePressed', para.x + 2)
    await drag('mouseMoved', para.x + 200)
    await drag('mouseReleased', para.x + 200)
    await click(`[...(document.getElementById('memex-tooltip-container')?.shadowRoot?.querySelectorAll('[icon*="highlight"]') ?? [])].find(e => e.getBoundingClientRect().width)`)
    await delay(3000)
    const highlights = () =>
        ext.background.evaluate(
            `globalThis.storageMan.collection('annotations').findObjects({}).then(all => all.filter(a => a.body).map(a => a.body))`,
        )
    assert.equal((await highlights()).length, 1, 'highlight was not saved')
    console.log('ok highlight')
    // The note steps below expect to be the only annotation
    await ext.background.evaluate(
        `(async () => { const c = globalThis.storageMan.collection('annotations'); for (const a of await c.findObjects({})) if (a.body) await c.deleteOneObject({ url: a.url }) })()`,
    )

    const sidebarText = () => page.evaluate(text('sidebar'))
    const comments = async () => (await storedNotes()).map((n) => n.comment)
    const inShadow = (name, selector) =>
        `${shadow(name)}?.querySelector(${JSON.stringify(selector)})`
    const noteCard = (t) =>
        `[...(${shadow('sidebar')}?.querySelectorAll('*') ?? [])].find(e => e.childElementCount === 0 && e.textContent.trim() === ${JSON.stringify(t)})`
    const step = async (name, run) => {
        await run()
        await page.screenshot(`${out}/${name}.png`)
        console.log('ok', name)
    }

    await step('edit', async () => {
        // Double-clicking a card opens it for editing
        const point = await page.waitFor(
            `(() => { const e = ${noteCard('first smoke note')}; if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()`,
        )
        for (const clickCount of [1, 2]) {
            for (const type of ['mousePressed', 'mouseReleased']) {
                await page.send('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount })
            }
        }
        await delay(1500)
        await page.screenshot(`${out}/editing.png`)
        console.log('editors', await page.evaluate(`JSON.stringify([...${shadow('sidebar')}.querySelectorAll('.ProseMirror')].map(e => [e.contentEditable, e.textContent.slice(0, 30), e === ${shadow('sidebar')}.activeElement]))`))
        const editors = `[...${shadow('sidebar')}.querySelectorAll('.ProseMirror')]`
        const editor = `${editors}.find(e => e.textContent.includes('first smoke note'))`
        assert(await page.evaluate(`Boolean(${editor})`), 'editor did not load the note')
        await click(editor)
        await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'End', code: 'End', windowsVirtualKeyCode: 35 })
        await page.send('Input.insertText', { text: ' edited' })
        await delay(500)
        const dump = () => page.evaluate(`JSON.stringify([...${shadow('sidebar')}.querySelectorAll('.ProseMirror')].map(e => e.innerHTML.slice(0, 60)))`)
        console.log('typed', await dump())
        await page.screenshot(`${out}/typed.png`)
        await ctrlEnter()
        await delay(3000)
        console.log('after save', await dump())
        assert.deepEqual(await comments(), ['first smoke note edited'])
        assert((await sidebarText()).includes('first smoke note edited'))
    })

    await step('close', async () => {
        await click(`[...${shadow('ribbon')}.querySelectorAll('[icon*="removeX"]')].find(e => e.getBoundingClientRect().width)`)
        await delay(2000)
        await page.screenshot(`${out}/closed.png`)
        // Still in the DOM when closed, so ask what is actually on screen
        const onScreen = await page.evaluate(`(() => { const e = ${noteCard('first smoke note edited')}; if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.left < innerWidth && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) })()`)
        assert.equal(onScreen, false)
    })

    const reopen = async () => {
        await ext.background.evaluate('globalThis.bgModules.inPageUI.showSidebar(), true')
        await page.waitFor(`${text('sidebar')}.includes('first smoke note edited')`, 20000)
        await delay(1500)
        const roots = await page.evaluate(`document.querySelectorAll('#memex-sidebar-container').length`)
        assert.equal(roots, 1, 'sidebar mounted more than once')
        assert.equal((await sidebarText()).split('first smoke note edited').length, 2)
    }
    await step('reopen', reopen)

    await step('reload', async () => {
        await page.send('Page.reload')
        await delay(6000)
        await reopen()
    })

    await step('delete', async () => {
        await click(noteCard('first smoke note edited'))
        await delay(800)
        await click(inShadow('sidebar', '[icon$="trash"], [icon$="trash.svg"]'))
        await delay(1500)
        const confirm = `[...${shadow('sidebar')}.querySelectorAll('*'), ...[...document.querySelectorAll('[id^="memex"]')].flatMap(h => [...(h.shadowRoot?.querySelectorAll('*') ?? [])])].find(e => e.childElementCount === 0 && /^(Delete|Confirm|Yes)$/.test(e.textContent.trim()))`
        await click(confirm)
        await delay(3000)
        assert.deepEqual(await comments(), [])
        assert.equal((await sidebarText()).includes('first smoke note'), false)
    })
} finally {
    console.log(ext.errors.filter((e) => !String(e.text).startsWith('{')).map((e) => `ERR ${e.where} ${e.kind} ${String(e.text).slice(0, 400)}`).slice(0, 6).join('\n'))
    await ext.close()
    server.close()
}
