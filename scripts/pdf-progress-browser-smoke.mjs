#!/usr/bin/env node
// Where one is up to in a PDF: recorded by page in the extension's reader,
// resumed there, found again by the web reader from the PDF's own web address,
// and brought back to the extension.
// Needs `npm run build`, `npm run web:build` and a sync server:
// see docs/browser-testing.md
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import { preview } from 'vite'
import * as drive from './extension-drive.mjs'

const { delay, until } = drive
const PAGES = 8
const out = 'tmp/pdf-progress-smoke'

/** A PDF of numbered pages, with an ID of its own so its fingerprint is new */
const makePdf = (id) => {
    const objects = [
        '<< /Type /Catalog /Pages 2 0 R >>',
        `<< /Type /Pages /Count ${PAGES} /Kids [${Array.from(
            { length: PAGES },
            (_, i) => `${4 + i * 2} 0 R`,
        ).join(' ')}] >>`,
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ]
    for (let page = 1; page <= PAGES; page++) {
        const text = `BT /F1 24 Tf 72 700 Td (Reading progress fixture, page ${page} of ${PAGES}) Tj ET`
        objects.push(
            `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${
                3 + page * 2
            } 0 R >>`,
            `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
        )
    }
    let body = '%PDF-1.4\n'
    const offsets = objects.map((object, i) => {
        const at = body.length
        body += `${i + 1} 0 obj\n${object}\nendobj\n`
        return at
    })
    const xref = body.length
    body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets
        .map((at) => `${String(at).padStart(10, '0')} 00000 n \n`)
        .join('')}trailer\n<< /Size ${
        objects.length + 1
    } /Root 1 0 R /ID [<${id}> <${id}>] >>\nstartxref\n${xref}\n%%EOF\n`
    return Buffer.from(body, 'latin1')
}

const fingerprint = Date.now().toString(16).padStart(32, '0')
const file = makePdf(fingerprint)
const web = http.createServer((req, res) => {
    res.writeHead(200, {
        'content-type': 'application/pdf',
        'access-control-allow-origin': '*',
        'cache-control': 'no-store',
    }).end(file)
})

const server = drive.testServer()
let account
let device
let webApp
let onScreen
try {
    fs.mkdirSync(out, { recursive: true })
    await new Promise((resolve) => web.listen(0, '127.0.0.1', resolve))
    const pdfUrl = `http://127.0.0.1:${web.address().port}/paper.pdf`
    const ownUrl = `https://memex.cloud/ct/${fingerprint}.pdf`
    const key = `page:memex.cloud/ct/${fingerprint}.pdf`
    account = await drive.testAccount(server)
    webApp = await preview({
        configFile: 'web/vite.config.ts',
        preview: { port: 0 },
        logLevel: 'error',
    })
    const origin = new URL(webApp.resolvedUrls.local[0]).origin

    device = await drive.device({ ...server, webUrl: origin })
    await device.signIn(account)
    const record = () =>
        device.bg.evaluate(
            `globalThis.bgModules.consumptionProgress.storage.getReading('${key}')`,
        )
    const openViewer = async () => {
        const page = await device.ext.open(
            device.url(`pdfjs/viewer.html?file=${encodeURIComponent(pdfUrl)}`),
            'viewer',
        )
        onScreen = page
        await page.waitFor(
            `document.querySelectorAll('.textLayer span').length`,
            90000,
        )
        await page.send('Page.bringToFront')
        return page
    }
    const scrollTop = `document.getElementById('viewerContainer').scrollTop`
    const wheel = async (page, x, y, deltaY) => {
        await page.send('Page.bringToFront')
        await page.send('Input.dispatchMouseEvent', {
            type: 'mouseWheel',
            x,
            y,
            deltaX: 0,
            deltaY,
        })
    }

    // Saved as a person would: highlighted, then put in a space
    const first = await drive.highlightPdf(device, pdfUrl)
    await delay(5000)
    await device.bg.evaluate(`(async () => {
        const lists = globalThis.bgModules.customLists
        const { localListId } = await lists.createCustomList({ name: 'PDF progress fixture' })
        await lists.insertPageToList({ id: localListId, url: '${ownUrl}', skipPageIndexing: true })
    })()`)
    await first.send('Page.close').catch(() => {})
    const viewer = await openViewer()
    await delay(7000)
    assert.equal(await record(), null, 'opening alone recorded a position')

    await wheel(viewer, 500, 400, 2000)
    const read = await until(record, (r) => r?.pageNumber > 1, 30000)
    assert.equal(read.pageCount, PAGES)
    assert.equal(read.completed, false)
    console.log('ok extension recorded', read.pageNumber, 'of', PAGES)
    await viewer.screenshot(`${out}/extension-recorded.png`)
    await viewer.send('Page.close').catch(() => {})

    const button = `document.getElementById('memex-reading-progress')?.shadowRoot?.querySelector('button')`
    const again = await openViewer()
    assert.ok(await again.waitFor(`Boolean(${button})`, 30000), 'no Resume')
    assert.match(
        await again.evaluate(`${button}.textContent`),
        new RegExp(`Page ${read.pageNumber} of ${PAGES}`),
    )
    await again.evaluate(
        `document.getElementById('viewerContainer').scrollTop = 0`,
    )
    await delay(500)
    await drive.click(again, button)
    const resumed = await again.waitFor(scrollTop, 10000)
    assert.ok(resumed > 0, 'Resume did not scroll the PDF')
    console.log('ok extension resumed')
    await again.screenshot(`${out}/extension-resumed.png`)

    // Left open while the web reads on, as is the dashboard: both should say
    // where that got to, without being reloaded
    const dashboard = await device.ext.open(
        device.url('options.html#/overview'),
        'dashboard',
    )
    onScreen = dashboard
    await drive.click(dashboard, drive.byText('Continue'))
    const cardSays = (page) =>
        `document.body.innerText.includes('Resume at Page ${page} of ${PAGES}')`
    assert.ok(
        await dashboard.waitFor(cardSays(read.pageNumber), 30000),
        'the card did not say where it was',
    )

    // The web reader is given only the address the PDF is on the web at
    // The extension may have signed the web app in already, else the form shows
    const login = await device.ext.open(origin + '/auth', 'web-login')
    onScreen = login
    const signedIn = `document.body.innerText.includes('Login Successful')`
    // The form shows first even when the extension is about to sign it in, so
    // that is given a while before filling anything in
    if (!(await login.waitFor(signedIn, 10000))) {
        for (const [type, value] of [
            ['email', account.email],
            ['password', account.password],
        ]) {
            await login.evaluate(
                `document.querySelector('input[type="${type}"]').focus()`,
            )
            await login.send('Input.insertText', { text: value })
        }
        await drive.click(login, drive.byText('Log in'))
        assert.ok(
            await login.waitFor(
                `${signedIn} || !location.pathname.startsWith('/auth')`,
                30000,
            ),
            'web sign-in failed',
        )
    }
    const reader = await device.ext.open(
        `${origin}/new?url=${encodeURIComponent(pdfUrl)}&noAutoOpen=true`,
        'web-reader',
    )
    onScreen = reader
    const inFrame = (expression) =>
        `(() => { const d = document.querySelector('iframe')?.contentDocument; return d?.getElementById('viewerContainer') && ${expression} })()`
    const resume = '[data-testid="reading-progress-resume"]'
    assert.ok(
        await reader.waitFor(
            `Boolean(document.querySelector('${resume}'))`,
            60000,
        ),
        'web reader did not find the PDF progress',
    )
    assert.match(
        await reader.evaluate(`document.body.innerText`),
        new RegExp(`Page ${read.pageNumber} of ${PAGES}`),
    )
    await delay(3000)
    await drive.click(reader, `document.querySelector('${resume}')`)
    assert.ok(
        await reader.waitFor(
            inFrame(`d.getElementById('viewerContainer').scrollTop`),
            15000,
        ),
        'web Resume did not scroll the PDF',
    )
    console.log('ok web reader found and resumed it')

    const box = await reader.evaluate(
        `(() => { const r = document.querySelector('iframe').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()`,
    )
    await wheel(reader, Math.round(box.x), Math.round(box.y), 2000)
    const further = await until(
        record,
        (r) => r.pageNumber > read.pageNumber,
        60000,
    )
    await reader.screenshot(`${out}/web-reader.png`)
    console.log('ok extension received the web position', further.pageNumber)

    onScreen = dashboard
    assert.ok(
        await dashboard.waitFor(cardSays(further.pageNumber), 30000),
        'the open dashboard did not take up the web position',
    )
    assert.ok(
        await again.waitFor(
            `${button}.textContent.includes('Page ${further.pageNumber} of ${PAGES}')`,
            30000,
        ),
        'the open viewer did not take up the web position',
    )
    console.log('ok open dashboard and viewer updated as it arrived')

    // And the other way: the web reader, left open, as the extension reads on
    await again.send('Page.bringToFront')
    // Past the web's page, short of the end: this viewer is on an earlier one
    await wheel(again, 400, 400, 3500)
    const onward = await until(
        record,
        (r) => r.pageNumber > further.pageNumber,
        60000,
    )
    assert.ok(
        await reader.waitFor(
            `document.body.innerText.includes('Page ${onward.pageNumber} of ${PAGES}')`,
            30000,
        ),
        'the open web reader did not take up the extension position',
    )
    console.log('ok open web reader updated as it arrived', onward.pageNumber)
    await again.send('Page.close').catch(() => {})

    // The dashboard's Resume opens the PDF already there, from where it came
    await dashboard.send('Page.bringToFront')
    const pages = async () =>
        (await dashboard.send('Target.getTargets')).targetInfos.filter(
            (t) => t.type === 'page',
        )
    await drive.spot(dashboard, drive.byText('Resume'))
    const before = new Set((await pages()).map((t) => t.targetId))
    await drive.click(dashboard, drive.byText('Resume'))
    const opened = await until(
        async () => (await pages()).filter((t) => !before.has(t.targetId)),
        (found) => found.length,
        30000,
    )
    assert.ok(
        opened[0].url.startsWith(device.url('pdfjs/viewer.html')) &&
            opened[0].url.includes(encodeURIComponent(pdfUrl)),
        `Resume opened ${opened[0].url}`,
    )
    const there = await device.ext.attachPage(opened[0].targetId, 'resumed')
    onScreen = there
    assert.ok(
        await there.waitFor(
            `document.getElementById('viewerContainer')?.scrollTop > 0 && PDFViewerApplication.pdfViewer.currentPageNumber === ${onward.pageNumber}`,
            60000,
        ),
        'Resume from the dashboard did not go to the page',
    )
    await delay(3000)
    assert.equal(
        await there.evaluate(
            'PDFViewerApplication.pdfViewer.currentPageNumber',
        ),
        onward.pageNumber,
        'the viewer moved away again',
    )
    console.log('ok dashboard Resume opened the PDF there')

    // Deleting the page leaves nothing of its progress or history
    await there.send('Page.close').catch(() => {})
    const progress = 'globalThis.bgModules.consumptionProgress.storage'
    await device.bg.evaluate(
        `${progress}.getReading('${key}').then(found => ${progress}.saveReading({ ...found, completed: true, updatedAt: Date.now() }))`,
    )
    const collections = ['consumptionReadingProgress', 'consumptionSessions']
    const held = async () =>
        (await Promise.all(collections.map((c) => account.records(c)))).map(
            (rows) => rows.length,
        )
    await until(held, ([progressRows, history]) => progressRows && history, 60000)
    await device.bg.evaluate(
        `globalThis.bgModules.pages.delPages(['${key.slice('page:'.length)}']).then(() => true)`,
    )
    assert.equal(await record(), null, 'the deleted page kept its progress')
    assert.deepEqual(await device.bg.evaluate(`${progress}.listSessions()`), [])
    await until(held, (counts) => counts.every((n) => !n), 60000)
    console.log('ok deleting the page cleared its progress and history, also on the server')

    // Nor any marker of it: this is the only device, and it has them all
    const markers = () => account.records(null, true)
    await until(markers, (rows) => !rows.length, 90000)
    console.log('ok no deletion markers left on the server')

    // Nor does a viewer left open on it bring anything back. Nothing was
    // recorded in this one, so it has nothing to find gone
    await device.bg.evaluate(`(async () => {
        await globalThis.bgModules.pages.options.storageManager.collection('pages').createObject({
            url: '${key.slice('page:'.length)}', fullUrl: '${ownUrl}', fullTitle: 'Saved again',
            domain: 'memex.cloud', hostname: 'memex.cloud',
        })
        const lists = globalThis.bgModules.customLists
        const { localListId } = await lists.createCustomList({ name: 'PDF orphan fixture' })
        await lists.insertPageToList({ id: localListId, url: '${ownUrl}', skipPageIndexing: true })
    })()`)
    const leftOpen = await openViewer()
    await delay(7000)
    await device.bg.evaluate(
        `globalThis.bgModules.pages.delPages(['${key.slice('page:'.length)}']).then(() => true)`,
    )
    await wheel(leftOpen, 500, 400, 2000)
    await delay(8000)
    assert.equal(await record(), null, 'an open viewer recorded a deleted page')
    console.log('ok an open viewer records nothing of a deleted page')
} catch (error) {
    await onScreen?.screenshot(`${out}/failed.png`).catch(() => {})
    throw error
} finally {
    if (device) {
        const errors = drive.errorsOf(device)
        if (errors.length) console.log(errors.slice(0, 15).join('\n'))
        await device.ext.close()
    }
    await account?.remove().catch((error) => console.log(error.message))
    await webApp?.close()
    web.closeAllConnections()
    web.close()
}
