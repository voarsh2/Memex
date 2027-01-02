#!/usr/bin/env node
// End-to-end browser check for the shared consumption-progress path:
// authenticated web reader -> Supabase records -> extension device download.
//
// Uses the local/dev Supabase configured by web/public/server.json. A real
// deployed dev account can be supplied with SMOKE_EMAIL and SMOKE_PASSWORD;
// in that mode the account is not deleted.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { randomUUID } from 'node:crypto'
import { preview } from 'vite'
import pg from 'pg'
import { launchExtension, delay } from './extension-cdp.mjs'
import { click, byText } from './extension-drive.mjs'

const server = JSON.parse(fs.readFileSync('web/public/server.json', 'utf8'))
const apiUrl = process.env.SUPABASE_URL ?? server.url
const key = process.env.SUPABASE_KEY ?? server.key
const dbUrl =
    process.env.SUPABASE_DB_URL ??
    'postgresql://postgres:postgres@127.0.0.1:54322/postgres'
const ytUrl =
    process.env.CONSUMPTION_PROGRESS_YOUTUBE_URL ??
    'https://www.youtube.com/watch?v=jNQXAC9IVRw'
const ytId = new URL(ytUrl).searchParams.get('v')
assert.ok(ytId, `YouTube URL must contain ?v=: ${ytUrl}`)

const suppliedAccount = Boolean(
    process.env.SMOKE_EMAIL && process.env.SMOKE_PASSWORD,
)
const email = process.env.SMOKE_EMAIL ?? `consumption-${randomUUID()}@memex.test`
const password = process.env.SMOKE_PASSWORD ?? randomUUID()
const out = `tmp/consumption-progress-smoke/${new Date()
    .toISOString()
    .replaceAll(':', '-')}`
const db = new pg.Client({ connectionString: dbUrl })
let browser
let second
let webApp
let listView
let createdAccount = false
let activePage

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

const eventually = async (look, seconds) => {
    for (let i = 0; i < seconds * 2; i++) {
        const value = await look().catch(() => null)
        if (value) return value
        await delay(500)
    }
    return null
}

// Observe actual cross-origin player telemetry, not a resume label or a
// storage value. The iframe is the source of truth for playback position.
// The player says that it is playing only as that changes, so what it has said
// is kept from before it is told to do anything
const hearPlayer = `if (!window.__smokePlayer) {
    window.__smokePlayer = new WeakMap()
    window.addEventListener('message', event => {
        if (event.origin !== 'https://www.youtube.com') return
        try {
            const message = typeof event.data === 'string' ? JSON.parse(event.data) : event.data
            let { info } = message
            if (message.event === 'onStateChange') info = { playerState: info }
            if (info && typeof info === 'object') {
                window.__smokePlayer.set(event.source, { ...window.__smokePlayer.get(event.source), ...info })
            }
        } catch {}
    })
}`
const playerFrame = `document.querySelector('iframe[src*="youtube.com/embed"]')`
const playerInfo = async (page) => page.evaluate(`new Promise(resolve => {
    ${hearPlayer}
    const frame = ${playerFrame}
    if (!frame) return resolve(null)
    setTimeout(() => resolve(window.__smokePlayer.get(frame.contentWindow) ?? null), 1000)
})`)
const commandPlayer = async (page, func, args = []) => page.evaluate(`(() => {
    ${hearPlayer}
    ${playerFrame}.contentWindow.postMessage(${JSON.stringify(JSON.stringify({event:'command',func,args}))}, 'https://www.youtube.com')
})()`)

const assertNotAutoplaying = async (page, label) => {
    activePage = page
    assert.ok(await page.waitFor(`(() => {
        const frames = [...document.querySelectorAll('iframe[src*="youtube.com/embed"]')]
        return frames.length > 0 && frames.every(frame =>
            (window.__smokeYoutubeMessages ?? []).some(event =>
                event.source === frame.contentWindow &&
                (typeof event.message.info?.playerState === 'number' ||
                 event.message.event === 'onStateChange')))
    })()`, 30000), `${label}: player never became observable`)
    const observed = await page.evaluate(`new Promise(resolve => {
        const frames = [...document.querySelectorAll('iframe[src*="youtube.com/embed"]')]
        const states = frames.map(() => [])
        const record = (event, source) => {
            const index = frames.findIndex(frame => frame.contentWindow === source)
            if (index < 0) return
            const state = event.event === 'onStateChange' ? event.info : event.info?.playerState
            if (typeof state === 'number') states[index].push(state)
        }
        for (const event of window.__smokeYoutubeMessages ?? []) record(event.message, event.source)
        const listen = event => {
            if (event.origin !== 'https://www.youtube.com') return
            const index = frames.findIndex(frame => frame.contentWindow === event.source)
            if (index < 0) return
            try {
                const message = typeof event.data === 'string' ? JSON.parse(event.data) : event.data
                record(message, event.source)
            } catch {}
        }
        window.addEventListener('message', listen)
        setTimeout(() => {
            window.removeEventListener('message', listen)
            resolve(states)
        }, 5000)
    })`)
    assert.ok(observed.length > 0 && observed.every(states => states.length > 0),
        `${label}: missing real player state telemetry: ${JSON.stringify(observed)}`)
    assert.ok(observed.every(states => !states.includes(1)),
        `${label}: video started before Play: ${JSON.stringify(observed)}`)
    console.log('ok no-autoplay', label, observed.map(states => [...new Set(states)]))
}

const openObserved = async (extension, url, label) => {
    const page = await extension.open('about:blank', label)
    await page.send('Page.addScriptToEvaluateOnNewDocument', {source: `
        window.__smokeYoutubeMessages = []
        window.addEventListener('message', event => {
            if (event.origin !== 'https://www.youtube.com') return
            try {
                const message = typeof event.data === 'string' ? JSON.parse(event.data) : event.data
                window.__smokeYoutubeMessages.push({message, source: event.source})
            } catch {}
        })
    `})
    await page.send('Page.navigate', {url})
    return page
}

const start = async (extension) =>
    extension.background.waitFor('Boolean(globalThis.bgModules)', 30000)

const progressKey = `youtube:${ytId}`
let space
const progress = {
    kind: 'video',
    resourceKey: progressKey,
    positionSeconds: 4,
    furthestSeconds: 4,
    durationSeconds: 19,
    completed: false,
    updatedAt: Date.now(),
}

try {
    fs.mkdirSync(out, { recursive: true })
    await db.connect()
    await db.query("set idle_session_timeout = '5min'")

    if (!suppliedAccount) {
        const result = await api('/auth/v1/signup', { email, password })
        assert.ok(result?.access_token, 'local smoke account was not created')
        createdAccount = true
    }

    const { access_token: token } = await api(
        '/auth/v1/token?grant_type=password',
        { email, password },
    )
    const device = randomUUID()
    await api('/rest/v1/rpc/register_device', { p_device: device }, token)
    await api(
        '/rest/v1/rpc/sync_push',
        {
            p_device: device,
            p_schema_version: '2026-12-24',
            p_changes: [
                {
                    sequence: 1,
                    collection: 'consumptionProgress',
                    key: progressKey,
                    operation: 'put',
                    value: progress,
                    changedWhen: progress.updatedAt,
                },
            ],
        },
        token,
    )
    console.log('ok seeded server progress', progressKey)

    webApp = await preview({
        configFile: 'web/vite.config.ts',
        preview: { port: 0 },
        logLevel: 'error',
    })
    const origin = new URL(webApp.resolvedUrls.local[0]).origin

    browser = await launchExtension(process.argv[2] ?? 'extension')
    await start(browser)
    await browser.background.evaluate(`chrome.storage.local.set({
        '@Sync-server': { server: ${JSON.stringify({ url: apiUrl, key, webUrl: origin })} }
    })`)
    const login = await browser.open(origin + '/auth', 'web-login')
    await login.waitFor(
        'Boolean(document.querySelector(\'input[type="email"]\'))',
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
    await delay(1000)
    if (!(await login.evaluate("document.body.innerText.includes('Login Successful')"))) {
        await click(login, byText('Log in')).catch(() => {})
    }
    const loggedIn = await login.waitFor(
        "(location.pathname !== '/auth' && location.pathname !== '/auth/') || document.body.innerText.includes('Login Successful')",
        30000,
    )
    if (!loggedIn) {
        await login.screenshot(`${out}/web-login-failed.png`).catch(() => {})
        throw new Error(
            `web login did not complete: ${await login
                .evaluate('document.body.innerText')
                .catch(() => 'unavailable')}`,
        )
    }
    console.log('ok web-login', await login.evaluate('location.href'))
    await delay(3000)

    // /new creates the same page-link route a user gets from the web UI, then
    // the reader creates the real YouTube IFrame API player in Edge.
    const reader = await openObserved(browser,
        origin + `/new?url=${encodeURIComponent(ytUrl)}`,
        'web-reader',
    )
    const readerRouted = await reader.waitFor(
        "location.pathname.startsWith('/c/')",
        60000,
    )
    assert.ok(readerRouted, `page link was not created: ${await reader.evaluate('location.href')}`)
    const progressUiReady = await reader.waitFor(
        "document.querySelector('[data-testid=\"youtube-progress-status\"]')?.innerText.includes('Resuming from')",
        60000,
    )
    if (!progressUiReady) {
        await reader.screenshot(`${out}/reader-not-ready.png`).catch(() => {})
        throw new Error(
            `reader did not show consumption progress UI at ${await reader
                .evaluate('location.href')
                .catch(() => 'unknown')}`,
        )
    }
    const resumeLabel = await reader.evaluate(
        'document.querySelector(\'[data-testid="youtube-progress-status"]\').innerText',
    )
    assert.match(resumeLabel, /Resuming from 0:04 of 0:19/)
    console.log('ok web-reader-resume', resumeLabel)
    const layout = await reader.evaluate(`(() => {
        const box = document.getElementById('YoutubeVideoBox').getBoundingClientRect()
        const player = document.querySelector('iframe[src*="youtube.com/embed"]').getBoundingClientRect()
        const status = document.querySelector('[data-testid="youtube-progress-status"]').getBoundingClientRect()
        return { availableWidth: box.width, width: player.width, height: player.height,
            statusBottom: status.bottom, playerTop: player.top }
    })()`)
    assert.ok(layout.width >= layout.availableWidth - 2,
        `reader player shrank inside its available width: ${JSON.stringify(layout)}`)
    assert.ok(Math.abs(layout.height - layout.width * 9 / 16) < 2,
        `reader player lost its 16:9 ratio: ${JSON.stringify(layout)}`)
    assert.ok(layout.statusBottom <= layout.playerTop,
        `resume status overlaps reader video: ${JSON.stringify(layout)}`)
    console.log('ok web-reader-layout', layout)
    await assertNotAutoplaying(reader, 'web-reader')
    await reader.screenshot(`${out}/web-reader-resume.png`).catch(() => {})

    // Ask the real YouTube iframe API to seek and play. This is a browser
    // postMessage to the iframe, not a mocked service or a unit-test player.
    await click(reader, 'document.querySelector(\'iframe[src*="youtube.com/embed"]\')')
    await commandPlayer(reader, 'seekTo', [12, true])
    await commandPlayer(reader, 'playVideo')
    const readerPlaying = await eventually(async () => {
        const info = await playerInfo(reader)
        return info?.playerState === 1 && info.currentTime >= 10 ? info : null
    }, 15)
    assert.ok(readerPlaying, 'reader did not play after explicit Play')
    await commandPlayer(reader, 'pauseVideo')

    const serverProgress = async () => {
        const { rows } = await db.query(
            `select r.data
             from records r
             join auth.users u on u.id = r.user_id
             where u.email = $1 and r.collection = 'consumptionProgress'
               and r.key = to_jsonb($2::text) and r.deleted = false`,
            [email, progressKey],
        )
        return rows[0]?.data
    }
    const written = await eventually(
        async () => {
            const found = await serverProgress()
            return found?.positionSeconds >= 10 ? found : null
        },
        20,
    )
    if (!written) {
        const last = await serverProgress()
        const message = `web reader did not upload real player progress; last record: ${JSON.stringify(
            last,
        )}`
        throw new Error(message)
    } else {
        assert.ok(written.furthestSeconds >= 10)
        console.log('ok web-player-upload', {
            positionSeconds: written.positionSeconds,
            furthestSeconds: written.furthestSeconds,
        })
    }

    // A fresh extension profile is the second device. It must receive the
    // server record through the existing personal-cloud sync path.
    second = await launchExtension(process.argv[2] ?? 'extension')
    await start(second)
    await second.background.evaluate(`(async () => {
        await chrome.storage.local.set({
            '@Sync-server': { server: ${JSON.stringify({ url: apiUrl, key })} }
        })
        await globalThis.bgModules.auth.remoteFunctions.loginWithEmailPassword(
            ${JSON.stringify({ email, password })}
        )
    })()`)
    const downloaded = await eventually(
        async () =>
            (
                await second.background.evaluate(
                    `globalThis.storageMan.collection('consumptionProgress').findObjects({})`,
                )
            ).find((item) => item.resourceKey === progressKey),
        30,
    )
    assert.ok(downloaded, 'second extension device did not download progress')
    assert.ok(downloaded.positionSeconds >= 4)
    assert.ok(downloaded.furthestSeconds >= 4)
    console.log('ok extension-device-download', {
        positionSeconds: downloaded.positionSeconds,
        furthestSeconds: downloaded.furthestSeconds,
    })

    space = await second.background.evaluate(`(async () => {
        const { customLists } = globalThis.bgModules
        const made = await customLists.createCustomList({ name: 'Consumption smoke videos' })
        await customLists.insertPageToList({
            id: made.localListId, url: ${JSON.stringify(ytUrl)},
            skipPageIndexing: false, suppressVisitCreation: true,
        })
        return made
    })()`)
    assert.ok(space.localListId, 'extension did not create Space')
    const uploadedSpace = await eventually(async () => {
        const { rows } = await db.query(
            "select 1 from records r join auth.users u on u.id = r.user_id where u.email = $1 and collection = 'pageListEntries' and data->>'listId' = $2",
            [email, String(space.localListId)],
        )
        return rows.length
    }, 30)
    assert.ok(uploadedSpace, 'extension-created Space not uploaded')
    console.log('ok extension-created-space', space.localListId)
    const dashboard = await openObserved(second, `chrome-extension://${second.extensionId}/options.html#/overview`, 'extension-dashboard')
    assert.ok(await dashboard.waitFor(`Boolean(document.querySelector('iframe[src*="youtube.com/embed"]'))`, 60000), 'dashboard did not create player')
    assert.ok(await dashboard.waitFor("document.body.innerText.includes('Resume from')", 30000), 'dashboard did not load progress')
    assert.match(await dashboard.evaluate(
        'document.querySelector(\'[data-testid="video-progress-status"]\')?.textContent',
    ) ?? '', /Resume from \d+:\d+ of \d+:\d+/,
    'extension video progress did not show the known total duration')
    await assertNotAutoplaying(dashboard, 'extension-dashboard')
    // Playback must really begin at the saved position. Do not seek here:
    // that would mask the missing resume bug this test is meant to catch.
    await commandPlayer(dashboard, 'playVideo')
    const resumed = await eventually(async () => {
        const info = await playerInfo(dashboard)
        return info?.currentTime >= 10 && info?.currentTime < 18 ? info : null
    }, 15)
    await commandPlayer(dashboard, 'pauseVideo')
    assert.ok(resumed, `extension did not resume actual playback: ${JSON.stringify(await playerInfo(dashboard))}`)
    console.log('ok extension-dashboard-actual-resume', resumed.currentTime)
    await dashboard.screenshot(`${out}/extension-dashboard-resume.png`)
    await commandPlayer(dashboard, 'seekTo', [6, true])
    await commandPlayer(dashboard, 'playVideo')
    await delay(1000)
    await commandPlayer(dashboard, 'pauseVideo')
    const extensionWritten = await eventually(async () => {
        const found = await serverProgress()
        return found?.positionSeconds >= 6 && found.positionSeconds < 10 && found.furthestSeconds >= 10 ? found : null
    }, 30)
    assert.ok(extensionWritten, `extension dashboard playback did not upload backward position while preserving furthest: ${JSON.stringify(await serverProgress())} ${JSON.stringify(await playerInfo(dashboard))}`)
    console.log('ok extension-dashboard-upload', extensionWritten)
    // The web reader is still open and paused: taking this position up must
    // not make it save its own older one as newer
    await delay(8000)
    const settled = await serverProgress()
    await delay(20000)
    assert.equal((await serverProgress()).updatedAt, settled.updatedAt,
        `a player which had not moved saved again: ${JSON.stringify(await serverProgress())}`)
    console.log('ok idle players write nothing back')

    let openedAt
    // The card's Resume opens the video itself, at where it got to just now
    const pages = async () =>
        (await dashboard.send('Target.getTargets')).targetInfos.filter(t => t.type === 'page')
    const before = new Set((await pages()).map(t => t.targetId))
    await click(dashboard, `document.querySelector('[data-testid="video-resume"]')?.querySelector('*')`)
    const opened = await eventually(async () =>
        (await pages()).find(t => !before.has(t.targetId) && t.url.includes('youtube.com')), 30)
    assert.ok(opened, 'video Resume opened nothing')
    openedAt = Number(new URL(opened.url).searchParams.get('t')?.replace('s', ''))
    assert.ok(Math.abs(openedAt - extensionWritten.positionSeconds) <= 1,
        `video Resume opened at ${openedAt}s, not ${extensionWritten.positionSeconds}s: ${opened.url}`)
    const watching = await second.attachPage(opened.targetId, 'video-resumed')
    const playingFrom = await watching.waitFor(
        `(() => { const v = document.querySelector('video'); return v && v.currentTime >= ${openedAt - 1} ? v.currentTime : null })()`,
        30000,
    )
    await watching.screenshot(`${out}/extension-video-resumed.png`)
    console.log('ok extension video Resume opened at', openedAt, 'player at', playingFrom)
    await watching.send('Page.close').catch(() => {})
    listView = await openObserved(browser,
        origin + `/c/${space.remoteListId}`,
        'web-list-view',
    )
    const listResume = await listView.waitFor(
        "document.body.innerText.includes('Resume from')",
        60000,
    )
    if (!listResume) {
        await listView.screenshot(`${out}/web-list-no-progress.png`).catch(() => {})
        throw new Error(
            `web list view did not expose saved video progress at ${await listView
                .evaluate('location.href')
                .catch(() => 'unknown')}: ${await listView
                .evaluate('document.body.innerText')
                .catch(() => 'unavailable')}`,
        )
    }
    console.log(
        'ok web-list-resume',
        await listView.evaluate(
            " [...document.querySelectorAll('*')].find((e) => e.textContent.trim().startsWith('Resume from'))?.textContent",
        ),
    )
    await assertNotAutoplaying(listView, 'web-list')
    const stableStatus = await listView.evaluate(
        'document.querySelector(\'[data-testid="web-video-progress-status"]\')?.textContent',
    )
    assert.match(stableStatus ?? '', /Resume from/)
    await delay(7000)
    assert.equal(await listView.evaluate(
        'document.querySelector(\'[data-testid="web-video-progress-status"]\')?.textContent',
    ), stableStatus, 'web card resume timestamp disappeared or changed while idle')
    await listView.screenshot(`${out}/web-list-stable-progress.png`)
    await listView.send('Emulation.setDeviceMetricsOverride', {
        width: 393, height: 852, deviceScaleFactor: 1, mobile: true,
    })
    await delay(500)
    const phoneLayout = await listView.evaluate(`(() => {
        const r = document.querySelector('iframe[src*="youtube.com/embed"]').getBoundingClientRect()
        return { videoWidth:r.width, videoHeight:r.height, left:r.left, right:r.right,
            viewport:innerWidth, content:document.documentElement.scrollWidth }
    })()`)
    await listView.screenshot(`${out}/web-video-card-mobile.png`)
    assert.ok(phoneLayout.content <= phoneLayout.viewport + 1,
        `web video list overflows phone width: ${JSON.stringify(phoneLayout)}`)
    assert.ok(phoneLayout.videoWidth >= 250 && phoneLayout.left >= 0 &&
        phoneLayout.right <= phoneLayout.viewport,
        `phone video preview collapsed or escaped the card: ${JSON.stringify(phoneLayout)}`)
    assert.ok(Math.abs(phoneLayout.videoWidth / phoneLayout.videoHeight - 16 / 9) < 0.1,
        `phone video preview is not 16:9: ${JSON.stringify(phoneLayout)}`)
    await listView.send('Emulation.clearDeviceMetricsOverride')
    await commandPlayer(listView, 'playVideo')
    const listPlayed = await eventually(async () => {
        const info = await playerInfo(listView)
        return info?.playerState === 1 && info.currentTime >= 6 ? info : null
    }, 10)
    await commandPlayer(listView, 'pauseVideo')
    assert.ok(listPlayed, 'web list did not resume after explicit Play')
    console.log('ok web-list-explicit-play', listPlayed.currentTime)

    // The dashboard was left open: it should take up what the web just saved,
    // somewhere far enough on to be told from where it was
    await commandPlayer(listView, 'seekTo', [12, true])
    await commandPlayer(listView, 'playVideo')
    await delay(2000)
    await commandPlayer(listView, 'pauseVideo')
    assert.ok(await eventually(async () => (await serverProgress()).positionSeconds >= 12, 30),
        'the web list did not save where it got to')
    const shown = await eventually(async () => {
        const saved = await serverProgress()
        const at = Math.floor(saved.positionSeconds)
        const status = await dashboard.evaluate(
            'document.querySelector(\'[data-testid="video-progress-status"]\')?.textContent',
        )
        return status?.includes(`0:${String(at).padStart(2, '0')} of`) && { at, status }
    }, 30)
    assert.ok(shown && shown.at >= 12, `open dashboard did not take up the web position: ${JSON.stringify(shown)}`)
    console.log('ok open dashboard updated as it arrived', shown.status)

    // YouTube's own page: offered, not jumped to, and what is watched is kept
    const before2 = await serverProgress()
    const site = await second.open(`https://www.youtube.com/watch?v=${ytId}`, 'youtube-site')
    // YouTube asks about cookies over a new profile's first visit, and stops
    // the video: refused, once it has had time to ask
    const refuse = `[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Reject all' && b.getBoundingClientRect().width)`
    if (await site.waitFor(`Boolean(${refuse})`, 10000)) {
        await click(site, refuse)
        await delay(3000)
    }
    const offer = `document.querySelector('#memex-reading-progress')?.shadowRoot.querySelector('button')`
    assert.ok(await site.waitFor(`${offer}?.textContent.startsWith('Resume watching')`, 30000),
        'no Resume control on the YouTube page')
    console.log('ok YouTube page offers', await site.evaluate(`${offer}.textContent`))
    await site.evaluate(`${offer}.click()`)
    const watched = await eventually(async () => {
        await site.evaluate(`void document.querySelector('video').play().catch(() => {})`)
        const saved = await serverProgress()
        return saved.updatedAt > before2.updatedAt &&
            saved.positionSeconds > before2.positionSeconds + 2 ? saved : null
    }, 40)
    await site.screenshot(`${out}/youtube-site.png`)
    assert.ok(watched, `watching on YouTube was not recorded: ${JSON.stringify(await serverProgress())}`)
    console.log('ok watching on YouTube recorded', watched.positionSeconds)

    // Watched to the end stays watched on rewinding, until asked again
    await site.evaluate(`(() => { const v = document.querySelector('video'); v.currentTime = v.duration - 1; return v.play().catch(() => {}) })()`)
    assert.ok(await site.waitFor(`${offer}?.textContent.startsWith('✓ Watched')`, 40000),
        'finishing on YouTube was not shown as watched')
    await site.evaluate(`(() => { const v = document.querySelector('video'); v.currentTime = 3; return v.play().catch(() => {}) })()`)
    await delay(7000)
    assert.equal((await serverProgress()).completed, true, 'rewinding made it unwatched')
    console.log('ok stays watched after rewinding')
    await site.evaluate(`${offer}.click()`)
    assert.ok(await eventually(async () => {
        const saved = await serverProgress()
        return saved.restarted && !saved.completed
    }, 30), 'Watch again did not start a new session')
    await site.evaluate(`(() => { const v = document.querySelector('video'); v.currentTime = v.duration - 1; return v.play().catch(() => {}) })()`)
    assert.ok(await site.waitFor(`${offer}?.textContent.startsWith('✓ Watched · 2 times')`, 40000),
        'a second watch through was not counted')
    console.log('ok watch again counted twice')
    assert.ok(await dashboard.waitFor("document.body.innerText.includes('Watched · 2 times')", 30000),
        'the dashboard did not say how many times')
    console.log('ok card counts the watches')

    // The card's own player has nothing to resume in a finished video: the
    // card still says that it was watched, once that player is ready
    await dashboard.send('Page.bringToFront')
    await dashboard.send('Page.reload')
    assert.ok(await dashboard.waitFor(`Boolean(${playerFrame})`, 60000), 'dashboard did not create player')
    await delay(10000)
    assert.match(await dashboard.evaluate(
        'document.querySelector(\'[data-testid="video-progress-status"]\')?.textContent',
    ) ?? '', /Watched · 2 times/, 'the finished video lost its progress strip')
    await dashboard.screenshot(`${out}/extension-dashboard-watched.png`)
    console.log('ok finished video keeps its strip')

    // The web app's card: watched, watched again, and counted
    const webStatus = `document.querySelector('[data-testid="web-video-progress-status"]')`
    await listView.send('Page.bringToFront')
    await listView.send('Page.reload')
    assert.ok(await listView.waitFor(`${webStatus}?.textContent.includes('completed · 2 times')`, 60000),
        `the web list did not say it was watched twice: ${await listView.evaluate(`${webStatus}?.textContent`)} ${JSON.stringify(await serverProgress())}`)
    await delay(8000)
    await click(listView, byText('Watch again'))
    assert.ok(await eventually(async () => {
        const saved = await serverProgress()
        return saved.restarted && !saved.completed
    }, 30), 'Watch again on the web did not start a new session')
    await commandPlayer(listView, 'playVideo')
    await delay(2000)
    await commandPlayer(listView, 'seekTo', [17, true])
    const webShown = await listView.waitFor(`${webStatus}?.textContent.includes('completed · 3 times')`, 40000)
    await listView.screenshot(`${out}/web-list-watched-again.png`)
    assert.ok(webShown, `the web list did not count it: ${await listView.evaluate(`${webStatus}?.textContent`)} ${JSON.stringify(await serverProgress())}`)
    console.log('ok web Watch again counted')
} finally {
    await activePage?.screenshot(`${out}/last-active-page.png`).catch(() => {})
    if (activePage) fs.writeFileSync(`${out}/last-player-messages.json`, JSON.stringify(
        await activePage.evaluate('(window.__smokeYoutubeMessages ?? []).map(e => e.message)').catch(() => []),
        null, 2,
    ))
    fs.writeFileSync(`${out}/errors.json`, JSON.stringify({ first: browser?.errors, second: second?.errors }, null, 2))
    await webApp?.close().catch(() => {})
    await Promise.all(
        [browser, second].map(async (extension) => {
            try {
                await extension?.close()
            } catch {}
        }),
    )
    if (createdAccount) {
        await db
            .query('delete from auth.users where email = $1', [email])
            .catch(() => {})
    }
    await db.end().catch(() => {})
}
