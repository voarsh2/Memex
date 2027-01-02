// Minimal Chrome DevTools Protocol harness: launches Edge with the unpacked
// extension in a throwaway profile and collects uncaught errors.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import net from 'node:net'
import { spawn, execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { setTimeout as delay } from 'node:timers/promises'
import WebSocket from 'ws'

export { delay }

export async function launchExtension(extensionDir, options = {}) {
    const edge = [
        process.env.EDGE_PATH,
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    ].find((candidate) => candidate && fs.existsSync(candidate))
    if (!edge) throw new Error('Microsoft Edge not found')

    const port = await new Promise((resolve) => {
        const server = net.createServer()
        server.listen(0, '127.0.0.1', () => {
            const { port } = server.address()
            server.close(() => resolve(port))
        })
    })
    // Pass the profile of a closed browser to start it again, as it was
    const profile =
        options.profile ??
        fs.mkdtempSync(path.join(os.tmpdir(), 'memex-ui-smoke-'))
    const browser = spawn(edge, [
        `--remote-debugging-port=${port}`,
        `--user-data-dir=${profile}`,
        `--load-extension=${path.resolve(extensionDir)}`,
        `--disable-extensions-except=${path.resolve(extensionDir)}`,
        // Quiet, and video still plays: without a working audio device its
        // clock all but stops
        '--mute-audio',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-background-networking',
        '--disable-component-update',
        '--disable-sync',
        '--edge-skip-compat-layer-relaunch',
        '--window-size=1400,900',
        // Windows calls a window which others cover hidden, and a hidden page
        // stops animating: the sidebar then never finishes sliding in
        '--disable-features=CalculateNativeWinOcclusion',
        '--disable-backgrounding-occluded-windows',
        '--disable-renderer-backgrounding',
        'about:blank',
    ], { stdio: 'ignore', windowsHide: true })
    const exited = new Promise((resolve) => browser.once('exit', resolve))

    let version
    for (let i = 0; i < 240 && !version; i++) {
        version = await fetch(`http://127.0.0.1:${port}/json/version`)
            .then((r) => r.json())
            .catch(() => delay(250))
    }
    if (!version) {
        browser.kill()
        throw new Error('Edge did not open its debugging port')
    }
    const ws = new WebSocket(version.webSocketDebuggerUrl)
    await new Promise((resolve, reject) => {
        ws.once('open', resolve)
        ws.once('error', reject)
    })

    let nextId = 1
    const pending = new Map()
    const sessions = new Map()
    const errors = []
    const send = (method, params = {}, sessionId) =>
        new Promise((resolve, reject) => {
            const id = nextId++
            pending.set(id, { resolve, reject })
            ws.send(JSON.stringify({ id, method, params, sessionId }))
            setTimeout(() => {
                if (pending.delete(id)) reject(new Error(`CDP timeout: ${method}`))
            }, 30000).unref()
        })

    ws.on('message', (raw) => {
        const message = JSON.parse(raw.toString())
        const waiting = pending.get(message.id)
        if (waiting) {
            pending.delete(message.id)
            if (message.error) waiting.reject(new Error(message.error.message))
            else waiting.resolve(message.result)
            return
        }
        const where = sessions.get(message.sessionId)
        // A "leave page?" prompt would hold the test up unseen: say so, and leave
        if (message.method === 'Page.javascriptDialogOpening') {
            console.log(`DIALOG ${where} ${message.params.type}`)
            send('Page.handleJavaScriptDialog', { accept: true }, message.sessionId)
                .catch(() => {})
        }
        const record = async (kind, fallback, values) => {
            const entry = { where, kind, text: fallback }
            errors.push(entry)
            // Thrown and logged objects arrive as handles; read what's in them
            const parts = await Promise.all(
                values.map((value) =>
                    !value?.objectId
                        ? value?.value ?? value?.description
                        : send('Runtime.callFunctionOn', {
                              objectId: value.objectId,
                              returnByValue: true,
                              functionDeclaration: `function () {
                                  const e = this.error ?? this.err ?? this
                                  return e.stack ?? e.message ?? JSON.stringify(e)
                              }`,
                          }, message.sessionId)
                              .then((r) => r.result.value)
                              .catch(() => value.description),
                ),
            )
            entry.text = parts.join(' ') || fallback
        }
        if (message.method === 'Runtime.exceptionThrown') {
            const d = message.params.exceptionDetails
            record('exception', d.text, [d.exception])
        }
        if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
            record('console.error', '', message.params.args)
        }
    })

    const targets = async () => (await send('Target.getTargets')).targetInfos

    async function attach(target, label) {
        const { sessionId } = await send('Target.attachToTarget', {
            targetId: target.targetId,
            flatten: true,
        })
        sessions.set(sessionId, label)
        await send('Runtime.enable', {}, sessionId)
        // A service worker has no pages, so no dialogs either
        await send('Page.enable', {}, sessionId).catch(() => {})
        const evaluate = async (expression) => {
            const result = await send(
                'Runtime.evaluate',
                { expression, awaitPromise: true, returnByValue: true, userGesture: true },
                sessionId,
            )
            if (result.exceptionDetails) {
                throw new Error(result.exceptionDetails.exception?.description)
            }
            return result.result.value
        }
        return {
            evaluate,
            send: (method, params) => send(method, params, sessionId),
            async waitFor(expression, timeout = 15000) {
                const end = Date.now() + timeout
                let value
                while (Date.now() < end) {
                    value = await evaluate(expression).catch(() => undefined)
                    if (value) return value
                    await delay(250)
                }
                return value
            },
            async screenshot(file) {
                const { data } = await send('Page.captureScreenshot', {}, sessionId)
                fs.writeFileSync(file, Buffer.from(data, 'base64'))
            },
        }
    }

    async function open(url, label) {
        const { targetId } = await send('Target.createTarget', { url })
        return attach({ targetId }, label)
    }

    // Edge ships component extensions of its own, so match on the manifest
    const { name } = JSON.parse(
        fs.readFileSync(path.join(extensionDir, 'manifest.json'), 'utf8'),
    )
    let background
    let extensionId
    const seen = new Set()
    for (let i = 0; i < 240 && !background; i++) {
        for (const target of await targets()) {
            if (target.type !== 'service_worker' || seen.has(target.targetId)) continue
            const session = await attach(target, 'background')
            const manifestName = await session
                .evaluate('chrome.runtime.getManifest().name')
                .catch(() => null)
            // A worker that is still starting can't answer yet; ask again later
            if (manifestName) seen.add(target.targetId)
            if (manifestName === name) {
                background = session
                extensionId = new URL(target.url).hostname
            }
        }
        if (!background) await delay(250)
    }
    if (!background) {
        browser.kill()
        throw new Error(`No service worker for ${name}`)
    }

    async function close({ keepProfile = false } = {}) {
        // Asked to close, so that what it has stored is written out
        if (keepProfile) {
            await send('Browser.close').catch(() => {})
            // The profile is free once the browser has gone; the limit is
            // only for one that hangs while closing
            await Promise.race([exited, delay(30000, null, { ref: false })])
        }
        ws.close()
        await promisify(execFile)('taskkill', ['/PID', String(browser.pid), '/T', '/F']).catch(() => {})
        await exited
        if (!keepProfile) {
            try {
                fs.rmSync(profile, { recursive: true, force: true })
            } catch {}
        }
    }

    return {
        extensionId, background, open, errors, close, profile,
        attachPage: (targetId, label) => attach({ targetId }, label),
    }
}
