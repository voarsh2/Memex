#!/usr/bin/env node
// Real Edge smoke for saved-page reading progress, across extension sync and
// the web reader. Uses a throwaway local account unless SMOKE_EMAIL/PASSWORD
// are supplied. The fixture is served locally; no external page is involved.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import { randomUUID } from 'node:crypto'
import { preview } from 'vite'
import pg from 'pg'
import { launchExtension, delay } from './extension-cdp.mjs'
import { click, byText } from './extension-drive.mjs'
import { testServer, testAccount } from './extension-drive.mjs'

const { url: apiUrl, key } = testServer()
const dbUrl =
    process.env.SUPABASE_DB_URL ??
    'postgresql://postgres:postgres@127.0.0.1:54322/postgres'
const suppliedAccount = Boolean(
    process.env.SMOKE_EMAIL && process.env.SMOKE_PASSWORD,
)
let account
let email
let password
const out = `tmp/reading-progress-smoke/${new Date()
    .toISOString()
    .replaceAll(':', '-')}`
const db = new pg.Client({ connectionString: dbUrl })
let browser
let webApp
let fixtureServer
let createdAccount = false
let activePage

const extensionResumeButton =
    `document.getElementById('memex-reading-progress')?.shadowRoot?.querySelector('button')`

async function assertExtensionResume(page, expected, label) {
    activePage = page
    assert.ok(await page.waitFor(`Boolean(${extensionResumeButton})`, 30000),
        `${label}: extension Resume reading button never appeared`)
    assert.equal(await page.evaluate('document.scrollingElement.scrollTop'), 0,
        `${label}: opening the page should not scroll automatically`)
    await click(page, extensionResumeButton)
    const ratio = await page.waitFor(`(() => {
        const el = document.scrollingElement
        return el.scrollTop > 0 ? el.scrollTop / (el.scrollHeight - el.clientHeight) : null
    })()`, 10000)
    assert.ok(Math.abs(ratio - expected.positionRatio) < 0.01,
        `${label}: actual scroll ratio ${ratio} differs from stored ${expected.positionRatio}`)
    console.log('ok extension explicit resume', label, ratio)
    await page.screenshot(`${out}/${label}.png`)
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
    const text = await response.text()
    assert.ok(response.ok, `${path}: ${response.status} ${text}`)
    return text ? JSON.parse(text) : null
}

const eventually = async (look, seconds = 30, predicate = Boolean) => {
    for (let i = 0; i < seconds * 2; i++) {
        const value = await look().catch(() => null)
        if (predicate(value)) return value
        await delay(500)
    }
    return null
}

const waitForLogin = async (login) => {
    await login.waitFor(
        "Boolean(document.querySelector('input[type=\"email\"]'))",
        30000,
    )
    await login.evaluate(
        'document.querySelector(\'input[type="email"]\').focus()',
    )
    await login.send('Input.insertText', { text: email })
    await login.evaluate(
        'document.querySelector(\'input[type="password"]\').focus()',
    )
    await login.send('Input.insertText', { text: password })
    const logIn = `[...document.querySelectorAll('body *')].reverse().find(e => e.childElementCount === 0 && e.textContent.trim() === 'Log in' && e.getBoundingClientRect().width)`
    await login.waitFor(`Boolean(${logIn})`, 20000)
    await click(login, byText('Log in'))
    await login.waitFor(
        "(location.pathname !== '/auth' && location.pathname !== '/auth/') || document.body.innerText.includes('Login Successful')",
        30000,
    )
}

const readRecord = async (collection, resourceKey) => {
    const { rows } = await db.query(
        `select r.data from records r
         join auth.users u on u.id = r.user_id
         where u.email = $1 and r.collection = $2
           and r.key = to_jsonb($3::text) and r.deleted = false`,
        [email, collection, resourceKey],
    )
    return rows[0]?.data
}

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

const selectProgress = async (page, value) => {
    await click(page, `document.querySelector('#consumption-filter-trigger, [data-testid="consumption-filter-trigger"]')`)
    await click(page, `document.querySelector('[data-testid="consumption-filter-${value}"]')`)
}

try {
    fs.mkdirSync(out, { recursive: true })
    await db.connect()
    await db.query("set idle_session_timeout = '5min'")

    if (suppliedAccount) {
        email = process.env.SMOKE_EMAIL
        password = process.env.SMOKE_PASSWORD
    } else {
        account = await testAccount({ url: apiUrl, key })
        email = account.email
        password = account.password
        createdAccount = true
    }
    const { access_token: token } = await api(
        '/auth/v1/token?grant_type=password',
        { email, password },
    )

    fixtureServer = http.createServer((request, response) => {
        const title = request.url?.startsWith('/untouched-fixture')
            ? 'Untouched reading fixture' : 'Local reading fixture'
        const paragraphs = Array.from(
            { length: 180 },
            (_, i) =>
                `<p id="section-${i}">Local reading fixture paragraph ${i}. ` +
                'This deliberately long text creates a real scrollable document. '.repeat(
                    18,
                ) +
                '</p>',
        ).join('\n')
        response.writeHead(200, {
            'content-type': 'text/html; charset=utf-8',
            'cache-control': 'no-store',
        })
        response.end(`<!doctype html><html><head><title>${title}</title>
            <style>body{font:18px/1.7 sans-serif;max-width:760px;margin:40px auto;padding:0 24px}</style>
            </head><body><h1>${title}</h1>${paragraphs}</body></html>`)
    })
    await new Promise((resolve) =>
        fixtureServer.listen(0, '127.0.0.1', resolve),
    )
    const fixtureUrl = `http://127.0.0.1:${fixtureServer.address().port}/reading-fixture`
    const resourceKey = `page:${fixtureUrl.replace(/^https?:\/\//, '')}`

    webApp = await preview({
        configFile: 'web/vite.config.ts',
        preview: { port: 0 },
        logLevel: 'error',
    })
    const origin = new URL(webApp.resolvedUrls.local[0]).origin
    browser = await launchExtension(process.argv[2] ?? 'extension')
    await browser.background.waitFor(
        'Boolean(globalThis.bgModules)',
        30000,
    )
    await browser.background.evaluate(`chrome.storage.local.set({
        '@Sync-server': { server: ${JSON.stringify({
            url: apiUrl,
            key,
            webUrl: origin,
        })} }
    })`)

    const login = await browser.open(origin + '/auth', 'web-login')
    await waitForLogin(login)
    console.log('ok web-login', await login.evaluate('location.href'))
    await delay(2500)
    const extensionLogin = await browser.background.evaluate(
        `(async () => {
            await chrome.storage.local.set({
                '@Sync-server': { server: ${JSON.stringify({ url: apiUrl, key, webUrl: origin })} }
            })
            return globalThis.bgModules.auth.remoteFunctions.loginWithEmailPassword(
                ${JSON.stringify({ email, password })}
            )
        })()`,
    )
    assert.equal(
        extensionLogin?.result?.status,
        'authenticated',
        `extension login failed: ${JSON.stringify(extensionLogin)}`,
    )
    console.log('ok extension-bridge-login')
    const { localListId, remoteListId } = await browser.background.evaluate(
        `(async () => {
            const lists = globalThis.bgModules.customLists
            const made = await lists.createCustomList({ name: 'Reading smoke fixture' })
            await lists.insertPageToList({
                id: made.localListId,
                url: ${JSON.stringify(fixtureUrl)},
                skipPageIndexing: false,
            })
            return made
        })()`,
    )
    assert.ok(localListId && remoteListId, 'could not create fixture Space')
    // Distinct untouched saved item proves Continue is a filter, not an
    // alternative rendering of every page in the selected Space.
    const untouchedUrl = fixtureUrl.replace('/reading-fixture', '/untouched-fixture')
    await browser.background.evaluate(
        `globalThis.bgModules.customLists.insertPageToList({
            id: ${localListId}, url: ${JSON.stringify(untouchedUrl)},
            skipPageIndexing: false,
        })`,
    )
    const uploaded = await eventually(async () => {
        const { rows } = await db.query(
            `select 1 from records r join auth.users u on u.id = r.user_id
             where u.email = $1 and r.collection = 'pageListEntries'
               and r.data->>'listId' = $2 and r.deleted = false`,
            [email, String(localListId)],
        )
        return rows.length
    })
    assert.ok(uploaded, 'extension fixture bookmark did not sync to server')
    console.log('ok saved fixture via extension API', { localListId, remoteListId })

    const extFixture = await browser.open(fixtureUrl, 'extension-fixture')
    await extFixture.waitFor('document.body.scrollHeight > innerHeight * 5', 30000)
    // Let the content script establish bookmark membership and tracker first.
    await delay(6000)
    const initial = await browser.background.evaluate(
        `globalThis.bgModules.consumptionProgress.storage.getReading(
            ${JSON.stringify(resourceKey)}
        )`,
    )
    assert.equal(initial, null, 'mounting the fixture unexpectedly wrote progress')
    const extGeometry = await extFixture.evaluate(
        '({ width: innerWidth, height: innerHeight })',
    )
    await wheel(extFixture, Math.round(extGeometry.width / 2), 300, 2400)
    await delay(1500)
    await wheel(extFixture, Math.round(extGeometry.width / 2), 300, 2400)
    const extRecord = await eventually(
        () =>
            browser.background.evaluate(
                `globalThis.bgModules.consumptionProgress.storage.getReading(
                    ${JSON.stringify(resourceKey)}
                )`,
            ),
        20,
    )
    assert.ok(extRecord, 'real extension wheel+dwell did not save reading progress')
    assert.ok(extRecord.positionRatio > 0.02, `invalid extension position: ${JSON.stringify(extRecord)}`)
    const extUploaded = await eventually(
        () => readRecord('consumptionReadingProgress', resourceKey),
        30,
    )
    assert.ok(extUploaded, 'extension reading progress did not upload')
    console.log('ok extension read and upload', {
        positionRatio: extUploaded.positionRatio,
        furthestRatio: extUploaded.furthestRatio,
    })
    assert.ok(await extFixture.waitFor(
        `Boolean(${extensionResumeButton})`, 10000,
    ), 'reading on a saved page did not expose the on-page progress control')
    // A table-of-contents fragment remains the same saved article. Change the
    // URL without scrolling, then use real non-scrolling input to check that
    // the content-script route guard does not remove the existing control.
    await extFixture.evaluate(
        "history.replaceState(history.state, '', '#section-10')",
    )
    await extFixture.send('Input.dispatchKeyEvent', {
        type: 'keyDown', key: 'Shift', code: 'ShiftLeft', modifiers: 8,
    })
    await extFixture.send('Input.dispatchKeyEvent', {
        type: 'keyUp', key: 'Shift', code: 'ShiftLeft',
    })
    assert.ok(await extFixture.evaluate(`Boolean(${extensionResumeButton})`),
        'same-article fragment navigation removed the on-page progress control')
    await extFixture.screenshot(`${out}/extension-onpage-progress.png`)
    console.log('ok extension on-page progress survives same-article fragment')
    const reopened = await browser.open(fixtureUrl, 'extension-reopened')
    await assertExtensionResume(reopened, extUploaded, 'extension-reopened')
    const afterResume = await browser.background.evaluate(
        `globalThis.bgModules.consumptionProgress.storage.getReading(${JSON.stringify(resourceKey)})`,
    )
    assert.equal(afterResume.updatedAt, extRecord.updatedAt,
        'extension Resume should not overwrite history before further reading')

    const reader = await browser.open(
        origin +
            `/new?url=${encodeURIComponent(fixtureUrl)}&noAutoOpen=true`,
        'web-reader',
    )
    assert.ok(
        await reader.waitFor("location.pathname.startsWith('/c/')", 60000),
        `reader route not created: ${await reader.evaluate('location.href')}`,
    )
    const resumeSelector = '[data-testid="reading-progress-resume"]'
    assert.ok(
        await reader.waitFor(`Boolean(document.querySelector(${JSON.stringify(resumeSelector)}))`, 60000),
        'web reader did not load shared reading progress',
    )
    const readerBefore = await reader.evaluate(`(() => {
        const frame = document.querySelector('iframe')
        const doc = frame?.contentDocument
        return doc?.scrollingElement?.scrollTop ?? null
    })()`)
    assert.equal(readerBefore, 0, 'reader mounted by restoring progress without an explicit action')
    const resumeLabel = await reader.evaluate(
        `document.querySelector(${JSON.stringify(resumeSelector)}).innerText`,
    )
    assert.match(resumeLabel, /Resume reading/)
    await click(reader, `document.querySelector(${JSON.stringify(resumeSelector)})`)
    const resumedTop = await reader.waitFor(`(() => {
        const doc = document.querySelector('iframe')?.contentDocument
        return doc && doc.scrollingElement.scrollTop > 0
            ? doc.scrollingElement.scrollTop : null
    })()`, 15000)
    assert.ok(resumedTop > 0, 'explicit web Resume did not scroll the real reader iframe')
    console.log('ok web reader loaded progress; explicit resume scrolled iframe', resumedTop)

    const frameBox = await reader.evaluate(`(() => {
        const r = document.querySelector('iframe').getBoundingClientRect()
        return { x: r.x, y: r.y, width: r.width, height: r.height }
    })()`)
    await wheel(
        reader,
        Math.round(frameBox.x + frameBox.width / 2),
        Math.round(frameBox.y + 300),
        2200,
    )
    await delay(2500)
    await wheel(
        reader,
        Math.round(frameBox.x + frameBox.width / 2),
        Math.round(frameBox.y + 300),
        2200,
    )
    // Wait for the second real wheel gesture to settle. The first gesture can
    // already have uploaded a valid intermediate record; that is not the
    // position a later Resume should be compared against.
    await delay(500)
    const expectedWebRatio = await reader.evaluate(`(() => {
        const el = document.querySelector('iframe').contentDocument.scrollingElement
        return el.scrollTop / (el.scrollHeight - el.clientHeight)
    })()`)
    assert.ok(expectedWebRatio > extUploaded.positionRatio + 0.01)
    const webRecord = await eventually(
        async () => {
            const found = await readRecord(
                'consumptionReadingProgress',
                resourceKey,
            )
            return found &&
                Math.abs(found.positionRatio - expectedWebRatio) < 0.001
                ? found
                : null
        },
        30,
    )
    assert.ok(
        webRecord,
        'additional real web-reader scrolling did not upload advanced progress',
    )
    console.log('ok web reader scroll uploaded', {
        positionRatio: webRecord.positionRatio,
        furthestRatio: webRecord.furthestRatio,
    })

    // Pull the web-written row through the authenticated extension device sync.
    const extensionDownloaded = await eventually(
        () =>
            browser.background.evaluate(`globalThis.bgModules.consumptionProgress.storage.getReading(
                ${JSON.stringify(resourceKey)}
            )`),
        30,
        (value) => value?.positionRatio >= webRecord.positionRatio,
    )
    assert.ok(extensionDownloaded, 'extension did not sync down web reading progress')
    console.log('ok extension synced web progress', extensionDownloaded.positionRatio)
    // The page left open says so too, without being reloaded
    assert.ok(await extFixture.waitFor(
        `${extensionResumeButton}?.textContent.endsWith('${Math.round(extensionDownloaded.positionRatio * 100)}%')`, 30000,
    ), 'the open page did not take up the web position')
    console.log('ok open page updated as it arrived')

    const webListView = await browser.open(
        origin + `/c/${remoteListId}`,
        'web-list-view',
    )
    activePage = webListView
    const webContinueLink = byText('Continue')
    assert.ok(
        await webListView.waitFor(`Boolean(${webContinueLink})`, 30000),
        'web collection view did not render Continue navigation',
    )
    await click(webListView, webContinueLink)
    const webContinueLoaded = await webListView.waitFor(
            `location.pathname.startsWith('/c/') &&
             document.body.innerText.includes('Local reading fixture') &&
             Boolean(document.querySelector('[data-testid="reading-progress-resume"]')) &&
             !document.body.innerText.includes('Untouched reading fixture')`,
            30000,
        )
    if (!webContinueLoaded) console.log('web Continue diagnostic', await webListView.evaluate(
        `({url:location.href,text:document.body.innerText,selects:[...document.querySelectorAll('select')].map(e=>({testid:e.dataset.testid,value:e.value}))})`,
    ))
    assert.ok(webContinueLoaded, 'web Continue did not show the saved article in the normal filtered view')
    assert.equal(await webListView.evaluate(
        "document.body.innerText.includes('Untouched reading fixture')",
    ), false, 'web In progress included untouched saved article')
    console.log('ok web Continue shows fixture')
    await webListView.screenshot(`${out}/web-continue.png`).catch(() => {})
    assert.match(await webListView.evaluate(
        'document.querySelector(\'[data-testid="web-reading-progress-status"]\')?.textContent',
    ) ?? '', /Reading position.*\d+%/,
    'web saved article did not expose its reading position')
    await webListView.send('Emulation.setDeviceMetricsOverride', {
        width: 393, height: 852, deviceScaleFactor: 1, mobile: true,
    })
    await delay(500)
    await webListView.screenshot(`${out}/web-continue-mobile.png`)
    const mobileWidth = await webListView.evaluate(
        '({ viewport: innerWidth, content: document.documentElement.scrollWidth })',
    )
    assert.ok(mobileWidth.content <= mobileWidth.viewport + 1,
        `web saved-items view overflows phone width: ${JSON.stringify(mobileWidth)}`)
    const headerBounds = await webListView.evaluate(`(() => {
        const logo = document.querySelector('[data-testid="web-header-logo"]').getBoundingClientRect()
        const navigation = document.querySelector('[data-testid="web-header-navigation"]').getBoundingClientRect()
        return { logoRight: logo.right, navigationLeft: navigation.left }
    })()`)
    assert.ok(headerBounds.navigationLeft >= headerBounds.logoRight + 8,
        `mobile account navigation overlaps the logo: ${JSON.stringify(headerBounds)}`)
    await selectProgress(webListView, 'completed')
    assert.ok(await webListView.waitFor(
        `!document.querySelector('[data-testid="reading-progress-resume"]') &&
         Boolean(document.querySelector('[data-testid="consumption-filter-trigger"]')) &&
         document.body.innerText.includes('No saved items match this progress filter')`,
        15000,
    ), 'empty filtered web view hid the control needed to change filters')
    await click(webListView, `document.querySelector('[data-testid="consumption-filter-trigger"]')`)
    await delay(500)
    const menuBounds = await webListView.evaluate(`(() => {
        const r = document.querySelector('[data-testid="consumption-filter-menu"]').getBoundingClientRect()
        return {left:r.left,right:r.right,width:innerWidth}
    })()`)
    assert.ok(menuBounds.left >= 0 && menuBounds.right <= menuBounds.width,
        `Progress menu escaped the phone viewport: ${JSON.stringify(menuBounds)}`)
    await webListView.screenshot(`${out}/web-progress-menu-mobile.png`)
    await click(webListView, `document.querySelector('[data-testid="consumption-filter-in-progress"]')`)
    await webListView.send('Emulation.clearDeviceMetricsOverride')
    assert.ok(await webListView.waitFor(
        'Boolean(document.querySelector(\'[data-testid="reading-progress-resume"]\'))', 15000,
    ))
    const pageLinkCount = async () => Number((await db.query(
        `select count(*) as total from records r join auth.users u on u.id=r.user_id
         where u.email=$1 and r.collection='customLists' and r.deleted=false
         and r.data->>'type'='page-link'`, [email],
    )).rows[0].total)
    const pageLinksBeforeResume = await pageLinkCount()
    await click(webListView, byText('Resume'))
    assert.ok(await webListView.waitFor(
        "location.pathname.startsWith('/c/all-saved-pages/p/')", 20000,
    ), 'Resume did not open the existing saved-page reader route')
    const webContinued = webListView
    activePage = webContinued
    const continuedWebRatio = await webContinued.waitFor(`(() => {
        const el = document.querySelector('iframe')?.contentDocument?.scrollingElement
        return el?.scrollTop > 0 ? el.scrollTop / (el.scrollHeight - el.clientHeight) : null
    })()`, 60000)
    assert.ok(continuedWebRatio && Math.abs(continuedWebRatio - webRecord.positionRatio) < 0.01,
        `web Continue required another click or restored wrong position: ${continuedWebRatio}`)
    assert.equal(await pageLinkCount(), pageLinksBeforeResume,
        'Resume created a new page-link/share instead of opening the saved item')
    await webContinued.screenshot(`${out}/web-continued.png`)
    console.log('ok web Continue restored reading in one click', continuedWebRatio)

    const extDashboard = await browser.open(
        `chrome-extension://${browser.extensionId}/options.html#/overview`,
        'extension-dashboard',
    )
    activePage = extDashboard
    assert.ok(
        await extDashboard.waitFor(
            `Boolean([...document.querySelectorAll('*')].find(e =>
                e.childElementCount === 0 &&
                e.textContent.trim() === 'Continue' &&
                e.getBoundingClientRect().width
            ))`,
            30000,
        ),
        'extension dashboard did not render Continue navigation',
    )
    await click(extDashboard, byText('Continue'))
    const extensionContinueLoaded = await extDashboard.waitFor(
            `document.body.innerText.includes(${JSON.stringify(new URL(fixtureUrl).host)}) &&
             Boolean(document.querySelector('[data-testid="reading-resume"]')) &&
             !document.body.innerText.includes('Untouched reading fixture')`,
            30000,
        )
    if (!extensionContinueLoaded) console.log('extension Continue diagnostic', await extDashboard.evaluate('document.body.innerText'))
    assert.ok(extensionContinueLoaded,
        'extension Continue did not show the saved article in normal results')
    assert.equal(await extDashboard.evaluate(
        "document.body.innerText.includes('Untouched reading fixture')",
    ), false, 'extension In progress included untouched saved article')
    console.log('ok extension Continue panel shows fixture')
    await extDashboard.screenshot(`${out}/extension-continue.png`).catch(() => {})
    await extDashboard.send('Emulation.setDeviceMetricsOverride', {
        width: 900, height: 900, deviceScaleFactor: 1, mobile: false,
    })
    await delay(500)
    await extDashboard.screenshot(`${out}/extension-continue-narrow.png`)
    await extDashboard.send('Emulation.clearDeviceMetricsOverride')
    const beforeTargets = new Set((await extDashboard.send('Target.getTargets')).targetInfos.map(t => t.targetId))
    await click(extDashboard, byText('Resume'))
    let target
    for (let i = 0; i < 40 && !target; i++) {
        target = (await extDashboard.send('Target.getTargets')).targetInfos.find(
            t => !beforeTargets.has(t.targetId) && t.type === 'page' && t.url === fixtureUrl,
        )
        if (!target) await delay(250)
    }
    assert.ok(target, 'extension Continue Resume did not open the saved article')
    // Attach the actual tab opened by the UI, not a surrogate browser.open().
    const continued = await browser.attachPage(target.targetId, 'extension-continued')
    // Resume was asked for, so there is nothing more to click
    const continuedRatio = await continued.waitFor(`(() => {
        const el = document.scrollingElement
        return el.scrollTop > 0 ? el.scrollTop / (el.scrollHeight - el.clientHeight) : null
    })()`, 30000)
    assert.ok(continuedRatio && Math.abs(continuedRatio - webRecord.positionRatio) < 0.01,
        `extension Resume needed another click or went elsewhere: ${continuedRatio}`)
    await continued.screenshot(`${out}/extension-continued.png`)
    console.log('ok extension Continue opened original article', target.url)

    // Reach the end using real input, not a synthetic scroll assignment.
    const continuedGeometry = await continued.evaluate('({ width: innerWidth, height: innerHeight })')
    await wheel(continued, Math.round(continuedGeometry.width / 2), 300, 1000000)
    const completed = await eventually(
        () => browser.background.evaluate(
            `globalThis.bgModules.consumptionProgress.storage.getReading(${JSON.stringify(resourceKey)})`,
        ),
        20,
        record => record?.completed === true,
    )
    assert.ok(completed, 'scrolling to the bottom and dwelling did not mark the article read')
    assert.ok(completed.positionRatio >= 0.97)
    assert.ok(await continued.waitFor(
        `${extensionResumeButton}?.textContent === '✓ Read · Read again'`, 10000,
    ), 'completed reading disappeared instead of displaying Read')
    await continued.screenshot(`${out}/extension-read.png`)
    assert.ok(await eventually(
        () => readRecord('consumptionReadingProgress', resourceKey),
        30,
        record => record?.completed === true,
    ), 'Read completion did not sync to the backend')
    await wheel(continued, Math.round(continuedGeometry.width / 2), 300, -2400)
    await delay(3000)
    assert.equal(await browser.background.evaluate(
        `(async () => (await globalThis.bgModules.consumptionProgress.storage.getReading(${JSON.stringify(resourceKey)})).completed)()`,
    ), true, 'scrolling back up undid Read completion')
    const completedReopened = await browser.open(fixtureUrl, 'extension-completed-reopened')
    activePage = completedReopened
    assert.ok(await completedReopened.waitFor(
        `${extensionResumeButton}?.textContent === '✓ Read · Read again'`, 30000,
    ), 'reopening a completed page did not show Read')
    console.log('ok extension bottom completion, visible Read, backend sync and reopen')

    // Read again: from the top, and finishing it a second time is counted
    await completedReopened.evaluate(`${extensionResumeButton}.click()`)
    assert.ok(await completedReopened.waitFor(
        `document.scrollingElement.scrollTop === 0 && !${extensionResumeButton}`, 15000,
    ), 'Read again did not start from the top')
    await delay(2500)
    await wheel(completedReopened, Math.round(continuedGeometry.width / 2), 300, 1000000)
    assert.ok(await completedReopened.waitFor(
        `${extensionResumeButton}?.textContent === '✓ Read · 2 times · Read again'`, 30000,
    ), 'a second read through was not counted')
    assert.ok(await eventually(
        async () => (await db.query(
            `select 1 from records where collection = 'consumptionSessions' and not deleted
             and data->>'resourceKey' = $1`, [resourceKey],
        )).rowCount,
        30,
        rows => rows === 2,
    ), 'the history did not sync as two rows')
    console.log('ok read again, counted twice and synced')

    await extDashboard.send('Page.reload')
    await click(extDashboard, byText('Continue'))
    await selectProgress(extDashboard, 'completed')
    assert.ok(await extDashboard.waitFor(
        "document.body.innerText.includes('Local reading fixture')", 20000,
    ), 'extension Completed filter did not show completed article')
    assert.ok(await extDashboard.waitFor(
        "document.body.innerText.includes('Reading completed · 2 times')", 20000,
    ), 'the card did not say how many times')
    console.log('ok card counts the reads')

    // Read again from the web app: a new read, which is counted when finished
    const webStatus = `document.querySelector('[data-testid="web-reading-progress-status"]')`
    const webAgain = await browser.open(origin + `/c/${remoteListId}`, 'web-read-again')
    activePage = webAgain
    assert.ok(await webAgain.waitFor(`${webStatus}?.textContent.includes('Reading completed · 2 times')`, 60000),
        'web did not show the article as read twice')
    await click(webAgain, byText('Read again'))
    assert.ok(await eventually(
        () => readRecord('consumptionReadingProgress', resourceKey),
        30, row => row?.restarted && !row.completed && row.positionRatio === 0,
    ), 'web Read again did not start a new read')
    await webAgain.send('Page.bringToFront')
    await reader.send('Page.bringToFront')
    await reader.send('Page.reload')
    assert.ok(await reader.waitFor(
        `document.querySelector('iframe')?.contentDocument?.scrollingElement?.scrollHeight > 2000`, 60000,
    ), 'web reader did not show the article again')
    await delay(5000)
    const box = await reader.evaluate(`(() => {
        const r = document.querySelector('iframe').getBoundingClientRect()
        return { x: r.x + r.width / 2, y: r.y + 300 }
    })()`)
    await wheel(reader, Math.round(box.x), Math.round(box.y), 1000000)
    assert.ok(await eventually(
        () => readRecord('consumptionReadingProgress', resourceKey),
        30, row => row?.completed,
    ), 'finishing it again in the web reader was not recorded')
    await webAgain.send('Page.bringToFront')
    assert.ok(await webAgain.waitFor(`${webStatus}?.textContent.includes('Reading completed · 3 times')`, 40000),
        `web did not count the third read: ${await webAgain.evaluate(`${webStatus}?.textContent`)}`)
    await webAgain.screenshot(`${out}/web-read-again.png`)
    console.log('ok web Read again, finished and counted')
    await click(extDashboard, `document.querySelector('button[aria-label="Progress actions"]')`)
    await click(extDashboard, byText('Clear progress'))
    assert.ok(await eventually(
        async () => ({ value: await browser.background.evaluate(
            `globalThis.bgModules.consumptionProgress.storage.getReading(${JSON.stringify(resourceKey)})`,
        ) }), 20, result => result.value == null,
    ), 'extension Clear progress did not finish')
    assert.equal(await browser.background.evaluate(
        `globalThis.bgModules.consumptionProgress.storage.getReading(${JSON.stringify(resourceKey)})`,
    ), null, 'extension Clear progress did not delete the reading record')
    assert.ok(await eventually(
        async () => ({ value: await readRecord('consumptionReadingProgress', resourceKey) }),
        30, result => result.value == null,
    ), 'extension Clear progress did not sync deletion to backend')
    // The existing open tab must not resurrect its cached completed row.
    await wheel(completedReopened, 600, 300, 2400)
    await delay(3500)
    assert.equal(await browser.background.evaluate(
        `globalThis.bgModules.consumptionProgress.storage.getReading(${JSON.stringify(resourceKey)})`,
    ), null, 'an already-open document recreated cleared history')
    await selectProgress(extDashboard, 'not-started')
    assert.ok(await extDashboard.waitFor(
        "document.body.innerText.includes('Local reading fixture') && document.body.innerText.includes('Untouched reading fixture')", 20000,
    ), 'Not started did not preserve saved articles after clearing history')
    await extDashboard.screenshot(`${out}/extension-cleared-not-started.png`)
    console.log('ok extension Clear progress sync, active tracker guard, saved content retained')

    // A genuinely new visit may create fresh progress after clearing.
    const newVisit = await browser.open(fixtureUrl, 'extension-new-reading')
    await delay(6000)
    await wheel(newVisit, 600, 300, 2400)
    assert.ok(await eventually(
        () => readRecord('consumptionReadingProgress', resourceKey),
        30, row => row?.positionRatio > 0 && !row.completed,
    ), 'new reading session did not start fresh after Clear progress')
    const scopedWeb = await browser.open(
        origin + `/c/${remoteListId}?consumption=in-progress`,
        'web-space-progress',
    )
    activePage = scopedWeb
    assert.ok(await scopedWeb.waitFor(
        "Boolean(document.querySelector('[data-testid=\"reading-progress-resume\"]')) && document.body.innerText.includes('Local reading fixture') && !document.body.innerText.includes('Untouched reading fixture')",
        30000,
    ), 'web Space-scoped In progress did not load')
    assert.equal(await scopedWeb.evaluate(
        "document.body.innerText.includes('Untouched reading fixture')",
    ), false)
    await click(scopedWeb, byText('Clear progress'))
    assert.ok(await eventually(
        async () => ({ value: await readRecord('consumptionReadingProgress', resourceKey) }),
        30, result => result.value == null,
    ), 'web Clear progress did not delete backend history')
    assert.ok(await eventually(
        async () => ({ value: await browser.background.evaluate(
            `globalThis.bgModules.consumptionProgress.storage.getReading(${JSON.stringify(resourceKey)})`,
        ) }), 30, result => result.value == null,
    ), 'web Clear progress did not sync deletion to extension')
    await selectProgress(scopedWeb, 'not-started')
    assert.ok(await scopedWeb.waitFor(
        "document.body.innerText.includes('Local reading fixture') && document.body.innerText.includes('Untouched reading fixture')",
        20000,
    ), 'web Clear progress removed saved content or broke filter switching')
    await scopedWeb.screenshot(`${out}/web-cleared-not-started.png`)
    console.log('ok web Space filter, Clear progress, extension sync and saved content retained')

    // Exercise the real hover footer with and without a custom Space row.
    // Bookmark membership keeps the same article saved after removing the Space.
    await browser.background.evaluate(`(async () => {
        await globalThis.bgModules.bookmarks.addBookmark({
            fullUrl: ${JSON.stringify(fixtureUrl)}, skipIndexing: true,
        })
        await globalThis.bgModules.consumptionProgress.remoteFunctions.setReadingConsumptionProgress({
            kind: 'reading', resourceKey: ${JSON.stringify(resourceKey)},
            sourceUrl: ${JSON.stringify(fixtureUrl)}, positionRatio: 0.4,
            furthestRatio: 0.4, completed: false, updatedAt: Date.now(),
        })
    })()`)
    const assertProgressAboveHoverFooter = async (label) => {
        activePage = extDashboard
        await extDashboard.send('Page.reload')
        assert.ok(await extDashboard.waitFor(
            `Boolean(${byText('Continue')})`, 30000,
        ))
        // Reload resets the dashboard's collapsed filter toolbar. Use its real
        // Continue navigation rather than trying to click a hidden picker.
        await click(extDashboard, byText('Continue'))
        const point = await extDashboard.waitFor(`(() => {
            const e = document.querySelector('[data-testid="consumption-progress-actions"]')
            if (!e) return null
            e.scrollIntoView({block:'center'})
            const r = e.getBoundingClientRect()
            return {x:r.left+r.width/2,y:r.top+r.height/2}
        })()`, 20000)
        assert.ok(point, `${label}: no progress controls`)
        await extDashboard.send('Page.bringToFront')
        await extDashboard.send('Input.dispatchMouseEvent', {
            type: 'mouseMoved', x: point.x, y: point.y,
        })
        assert.ok(await extDashboard.waitFor(`(() => {
            const progress = document.querySelector('[data-testid="consumption-progress-actions"]')
            const footer = progress?.parentElement?.parentElement?.querySelector('[data-testid="page-result-footer"]')
            if (!progress || !footer || getComputedStyle(footer).display === 'none') return false
            const p = progress.getBoundingClientRect(), f = footer.getBoundingClientRect()
            return f.height > 0 && f.top >= p.bottom - 1 &&
                progress.contains(document.elementFromPoint(p.left+p.width/2,p.top+p.height/2))
        })()`, 10000), `${label}: hover footer covered or clipped the progress controls`)
        await extDashboard.screenshot(`${out}/${label}.png`)
        console.log('ok extension hover progress remains above footer', label)
    }
    await assertProgressAboveHoverFooter('extension-progress-hover-with-space')
    await browser.background.evaluate(
        `globalThis.bgModules.customLists.removePageFromList({
            id: ${localListId}, url: ${JSON.stringify(fixtureUrl)},
        })`,
    )
    assert.equal(await browser.background.evaluate(
        `globalThis.bgModules.customLists.fetchPageLists({
            url: ${JSON.stringify(fixtureUrl)},
        }).then(ids => ids.includes(${localListId}))`,
    ), false, 'hover regression fixture still belonged to its Space')
    await assertProgressAboveHoverFooter('extension-progress-hover-without-space')
} finally {
    if (activePage) await activePage.screenshot(`${out}/last-active-page.png`).catch(() => {})
    fs.writeFileSync(
        `${out}/errors.json`,
        JSON.stringify(browser?.errors ?? [], null, 2),
    )
    if (browser && process.exitCode) {
        await browser.background
            .send('Page.captureScreenshot')
            .then(({ data }) =>
                fs.writeFileSync(
                    `${out}/failure-background.png`,
                    Buffer.from(data, 'base64'),
                ),
            )
            .catch(() => {})
    }
    await webApp?.close().catch(() => {})
    await new Promise((resolve) =>
        fixtureServer?.close(() => resolve()) ?? resolve(),
    )
    try {
        await browser?.close()
    } catch {}
    if (createdAccount) {
        await db
            .query('delete from auth.users where email = $1', [email])
            .catch(() => {})
    }
    await db.end().catch(() => {})
}
