#!/usr/bin/env node
// A fresh install must end up with its first-install setup.
import assert from 'node:assert/strict'
import { launchExtension, delay } from './extension-cdp.mjs'

const ext = await launchExtension(process.argv[2] ?? 'extension')
try {
    await ext.background.waitFor('Boolean(globalThis.bgModules)', 30000)
    await delay(8000)
    const state = await ext.background.evaluate(`(async () => {
        const find = (c) => globalThis.storageMan.collection(c).findObjects({})
        const settings = Object.fromEntries((await find('settings')).map((r) => [r.key, r.value]))
        return {
            tagsOff: settings['@Extension-areTagsMigratedToSpaces'],
            pdfAutoOpen: settings['@PDFIntegration-shouldAutoOpen'],
            inbox: (await find('customLists')).some((l) => l.name === 'Inbox'),
            templates: (await find('templates')).length > 0,
        }
    })()`)
    assert.deepEqual(state, {
        tagsOff: true,
        pdfAutoOpen: false,
        inbox: true,
        templates: true,
    })
    console.log('install setup ok', JSON.stringify(state))
} finally {
    await ext.close()
}
