// Driving the built extension as a person would, for browser checks.
// Goes with extension-cdp.mjs, which starts the browser. See docs/browser-testing.md
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { randomUUID } from 'node:crypto'
import { launchExtension, delay } from './extension-cdp.mjs'

export { delay }

/** SUPABASE_URL and SUPABASE_KEY, else the server the web app is set to use */
export function testServer() {
    const file = 'web/public/server.json'
    const saved = fs.existsSync(file)
        ? JSON.parse(fs.readFileSync(file, 'utf8'))
        : {}
    const url = process.env.SUPABASE_URL ?? saved.url
    const key = process.env.SUPABASE_KEY ?? saved.key
    assert.ok(url && key, `Set SUPABASE_URL and SUPABASE_KEY, or write ${file}`)
    // Checks make and delete accounts: a server elsewhere has to be named
    assert.ok(
        process.env.SUPABASE_URL ||
            ['localhost', '127.0.0.1'].includes(new URL(url).hostname),
        `${url} is not local: set SUPABASE_URL to use it`,
    )
    return { url, key }
}

/**
 * A throwaway account, made and looked at through the server's own API, so no
 * database access is needed. `remove` it when done, whatever happened
 */
export async function testAccount({ url, key }) {
    const credentials = {
        email: `check-${randomUUID()}@memex.test`,
        password: randomUUID(),
    }
    let session
    const call = async (path, body) => {
        const response = await fetch(url + path, {
            method: 'POST',
            headers: {
                apikey: key,
                'content-type': 'application/json',
                ...(session
                    ? { authorization: `Bearer ${session.access_token}` }
                    : {}),
            },
            body: JSON.stringify(body),
        })
        const text = await response.text()
        assert.ok(response.ok, `${path}: ${response.status} ${text}`)
        return text ? JSON.parse(text) : null
    }
    session = await call('/auth/v1/signup', credentials)
    assert.ok(session.access_token, 'sign-up needs no e-mail confirmation')

    return {
        ...credentials,
        /** What the server holds of one collection, or its deletion markers */
        async records(collection, deleted = false) {
            const response = await fetch(
                `${url}/rest/v1/records?${
                    collection ? `collection=eq.${collection}&` : ''
                }deleted=is.${deleted}&select=collection,key,data`,
                {
                    headers: {
                        apikey: key,
                        authorization: `Bearer ${session.access_token}`,
                    },
                },
            )
            assert.ok(response.ok, `records: ${response.status}`)
            return response.json()
        },
        /** Names of stored files of one kind: 'pdf', 'archive', 'htmlBody'... */
        async files(kind) {
            const found = await call('/storage/v1/object/list/media', {
                prefix: `${session.user.id}/${kind}`,
            })
            return found.map((file) => file.name)
        },
        async canSignIn() {
            const response = await fetch(
                `${url}/auth/v1/token?grant_type=password`,
                {
                    method: 'POST',
                    headers: {
                        apikey: key,
                        'content-type': 'application/json',
                    },
                    body: JSON.stringify(credentials),
                },
            )
            return response.ok
        },
        async remove() {
            if (await this.canSignIn()) {
                await call('/functions/v1/delete-account', {})
            }
        },
    }
}

/** A browser profile of its own with the extension started, set to a server */
export async function device(server, extensionDir = 'extension') {
    const ext = await launchExtension(extensionDir)
    const bg = ext.background
    await bg.waitFor('Boolean(globalThis.bgModules)', 90000)
    // The tab opened on install would otherwise take over from a later page
    await delay(3000)
    await bg.evaluate(
        `chrome.storage.local.set({ '@Sync-server': { server: ${JSON.stringify(
            server,
        )} } }).then(() => true)`,
    )
    return {
        ext,
        bg,
        url: (path) => `chrome-extension://${ext.extensionId}/${path}`,
        async signIn({ email, password }) {
            const answer = await bg.evaluate(
                `globalThis.bgModules.auth.remoteFunctions.loginWithEmailPassword(${JSON.stringify(
                    { email, password },
                )})`,
            )
            assert.equal(answer.result.status, 'authenticated')
        },
    }
}

/** Looks until `test` passes, then returns what it passed on */
export async function until(look, test, timeout = 90000) {
    const end = Date.now() + timeout
    let value = await look()
    while (!test(value)) {
        assert.ok(
            Date.now() < end,
            `never happened, last seen: ${JSON.stringify(value)}`,
        )
        await delay(2000)
        value = await look()
    }
    return value
}

// Real input events: synthetic clicks miss what listens for a person's
export const mouse = (page, type, { x, y }) =>
    page.send('Input.dispatchMouseEvent', {
        type,
        x,
        y,
        button: 'left',
        buttons: type === 'mouseReleased' ? 0 : 1,
        clickCount: 1,
    })

/** The middle of the element an expression finds, once it is there */
export async function spot(page, element) {
    const at = await page.waitFor(
        `(() => { const e = ${element}; if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null })()`,
        30000,
    )
    assert.ok(at, `nothing to click: ${element}`)
    return at
}

export async function click(page, element) {
    await page.send('Page.bringToFront')
    await spot(page, element)
    // Looked for again once it has stopped moving
    await delay(500)
    const at = await spot(page, element)
    await mouse(page, 'mousePressed', at)
    await mouse(page, 'mouseReleased', at)
}

/** The last on screen with just these words */
export const byText = (words) =>
    `[...document.querySelectorAll('div, button, span, a')].filter(e => e.textContent.trim() === ${JSON.stringify(
        words,
    )} && e.getBoundingClientRect().width).at(-1)`

/**
 * Opens a PDF in the extension's viewer and highlights a line, which saves it.
 * The caller waits for whatever it expects to be saved
 */
export async function highlightPdf(on, fileUrl) {
    const page = await on.ext.open(
        on.url(`pdfjs/viewer.html?file=${encodeURIComponent(fileUrl)}`),
        'pdf',
    )
    await page.waitFor(
        `document.querySelectorAll('.textLayer span').length`,
        90000,
    )
    await page.send('Page.bringToFront')
    // A selection made before the tooltip is listening brings nothing up
    assert.ok(
        await page.waitFor(
            `Boolean(document.getElementById('memex-tooltip-container'))`,
            60000,
        ),
        'the tooltip never loaded',
    )
    await delay(2000)
    const line = await page.evaluate(
        `(() => { const r = [...document.querySelectorAll('.textLayer span')].find(s => s.textContent.trim().length > 15).getBoundingClientRect(); return { x: r.x, y: r.y + r.height / 2, width: r.width } })()`,
    )
    const end = { x: line.x + line.width - 2, y: line.y }
    await mouse(page, 'mousePressed', { x: line.x + 2, y: line.y })
    await mouse(page, 'mouseMoved', end)
    await mouse(page, 'mouseReleased', end)
    await click(
        page,
        `[...(document.getElementById('memex-tooltip-container')?.shadowRoot?.querySelectorAll('[icon*="highlight"]') ?? [])].find(e => e.getBoundingClientRect().width)`,
    )
    return page
}

/** Highlights an element's text on a web page with Alt+A, which saves the page */
export async function highlightPage(on, url, selector) {
    const page = await on.ext.open(url, 'page')
    const element = `document.querySelector(${JSON.stringify(selector)})`
    await page.waitFor(`Boolean(${element})`)
    // For the content script to be listening
    await delay(5000)
    await page.send('Page.bringToFront')
    await page.evaluate(
        `(() => { const r = document.createRange(); r.selectNodeContents(${element}); getSelection().removeAllRanges(); getSelection().addRange(r); return true })()`,
    )
    for (const type of ['keyDown', 'keyUp']) {
        await page.send('Input.dispatchKeyEvent', {
            type,
            modifiers: 1,
            key: 'a',
            code: 'KeyA',
            windowsVirtualKeyCode: 65,
        })
    }
    return page
}

/** Uncaught errors of a device, without the eventless ones */
export const errorsOf = (on) => [
    ...new Set(
        on.ext.errors
            .filter((e) => e.text !== '{"isTrusted":true}')
            .map((e) => `${e.where}: ${e.text.split('\n')[0].slice(0, 200)}`),
    ),
]
