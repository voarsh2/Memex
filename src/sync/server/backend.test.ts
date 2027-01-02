/**
 * The extension's own sign-in and sync engine, with a stand-in for Supabase
 * which keeps what it is sent.
 */
import { setupBackgroundIntegrationTest } from 'src/tests/background-integration-tests'
import { createAuthServices } from 'src/services/local-services'
import MemoryBrowserStorage from 'src/util/tests/browser-storage'
import { LocationSchemeType } from '@worldbrain/memex-common/ts/personal-cloud/storage/types'
import { SupabaseAuthService } from '@worldbrain/memex-common/ts/sync-server/auth'
import { SupabasePersonalCloudBackend } from './backend'
import { SupabaseMediaBackend } from './media'
import { SupabasePdfUploads } from './media'
import { PersonalCloudUpdateType } from '@worldbrain/memex-common/ts/personal-cloud/backend/types'
import {
    mediaPath,
    SupabaseClient,
} from '@worldbrain/memex-common/ts/sync-server/client'
import {
    clean,
    uploadedRecord,
} from '@worldbrain/memex-common/ts/sync-server/records'
import { ServerStateStore } from '@worldbrain/memex-common/ts/sync-server/store'
import { checkServerUrl } from '@worldbrain/memex-common/ts/sync-server/client'
import { checkStripePlan } from '@worldbrain/memex-common/ts/subscriptions/storage'

// Its error reporter needs a browser API which this environment lacks
jest.mock('src/util/raven')

function fakeServer() {
    const state = {
        lastSeq: 0,
        records: new Map<string, any>(),
        texts: new Map<string, string>(),
        down: false,
        version: 0,
        /** What file storage answers with, in place of the file */
        fileError: null as { status: number; body: object } | null,
        /** As above, for sending a file */
        uploadError: null as { status: number; body: object } | null,
        pushError: null as { status: number; body: object } | null,
        pushDelayMs: 0,
        /** More changes than this at once take too long to save */
        pushLimit: Infinity,
        /** Parts of a shared space still to copy. Null: an older server */
        toShare: 0 as number | null,
        shareRequests: 0,
        /** A part larger than this takes too long to copy */
        shareLimit: Infinity,
        shareSizes: [] as number[],
        uploads: [] as string[],
        removed: [] as string[],
        listeners: [] as (() => void)[],
        rows: new Map<string, any>(),
    }
    const reply = (body: any, status = 200) =>
        ({
            ok: status < 300,
            status,
            text: async () => JSON.stringify(body),
        }) as Response

    const fetch = (async (url: string, init: any) => {
        // Files are sent as they are, not as JSON
        const body =
            init.body && !url.includes('/storage/')
                ? JSON.parse(init.body)
                : null
        if (url.includes('/auth/v1/')) {
            if (body.password === 'wrong') {
                return reply({ error_code: 'invalid_credentials' }, 400)
            }
            return reply({
                access_token: 'token',
                refresh_token: 'refresh',
                expires_in: 3600,
                user: { id: 'user-1', email: 'test@memex.test' },
            })
        }
        if (state.down) {
            return reply({ message: 'server down' }, 500)
        }
        if (url.includes('/devices?')) {
            return reply([{ last_seq: state.lastSeq }])
        }
        if (url.endsWith('/sync_push')) {
            if (state.pushError) {
                const error = state.pushError
                state.pushError = null
                return reply(error.body, error.status)
            }
            if (body.p_changes.length > state.pushLimit) {
                return reply(
                    { message: 'canceling statement due to statement timeout' },
                    500,
                )
            }
            if (state.pushDelayMs) {
                await new Promise((resolve) =>
                    setTimeout(resolve, state.pushDelayMs),
                )
            }
            for (const change of body.p_changes) {
                if (change.sequence <= state.lastSeq) {
                    continue
                }
                state.records.set(
                    `${change.collection} ${JSON.stringify(change.key)}`,
                    change.operation === 'put' ? change.value : null,
                )
                state.rows.set(
                    `${change.collection} ${JSON.stringify(change.key)}`,
                    {
                        version: ++state.version,
                        collection: change.collection,
                        key: change.key,
                        deleted: change.operation === 'delete',
                        data: change.value ?? null,
                        device_id: body.p_device,
                    },
                )
                state.lastSeq = change.sequence
            }
            state.listeners.forEach((tell) => tell())
            return reply(state.lastSeq)
        }
        if (url.includes('/storage/v1/object/')) {
            if (init.method === 'DELETE') {
                state.removed.push(...JSON.parse(init.body).prefixes)
            }
            if (state.fileError && init.method === 'GET') {
                return reply(state.fileError.body, state.fileError.status)
            }
            if (init.method === 'POST') {
                if (state.uploadError) {
                    const { body, status } = state.uploadError
                    return reply(body, status)
                }
                state.uploads.push(url.split('/storage/v1/object/media/')[1])
            }
            return new Response('{}')
        }
        if (url.includes('/page_versions?')) {
            return reply([])
        }
        if (url.includes('/records?')) {
            const query = new URL(url).searchParams
            if (query.get('collection') === 'eq.:media') {
                const rows = [...state.rows.values()].filter(
                    (row) =>
                        row.collection === ':media' &&
                        row.version > Number(query.get('version').slice(3)),
                )
                return new Response(JSON.stringify(rows))
            }
            const count = [...state.rows.values()].filter(
                (row) =>
                    row.version > Number(query.get('version').slice(3)) &&
                    row.device_id !== query.get('device_id').slice(4),
            ).length
            return new Response(null, {
                headers: { 'content-range': `*/${count}` },
            })
        }
        if (url.endsWith('/sync_pull')) {
            return reply(
                [...state.rows.values()]
                    .filter((row) => row.version > body.p_after)
                    .sort((a, b) => a.version - b.version)
                    .slice(0, body.p_limit),
            )
        }
        if (url.endsWith('/sync_page_texts')) {
            return reply(
                body.p_urls
                    .filter((page) => state.texts.has(page))
                    .map((page) => ({
                        page_url: page,
                        text: state.texts.get(page),
                    })),
            )
        }
        if (url.endsWith('/share_continue')) {
            state.shareRequests++
            if (state.toShare === null) {
                return reply({ code: 'PGRST202', message: 'no function' }, 404)
            }
            const size = JSON.parse(init.body as string).p_size
            state.shareSizes.push(size)
            if (size > state.shareLimit) {
                return reply(
                    { message: 'canceling statement due to statement timeout' },
                    500,
                )
            }
            state.toShare = Math.max(state.toShare - 1, 0)
            return reply(state.toShare)
        }
        if (url.endsWith('/sync_push_texts')) {
            for (const { url, text } of body.p_texts) {
                state.texts.set(url, text)
            }
        }
        return reply(null)
    }) as typeof globalThis.fetch

    return { state, fetch }
}

const until = async (
    condition: () => boolean | Promise<boolean>,
    attempts = 200,
) => {
    for (let i = 0; i < attempts; i++) {
        if (await condition()) {
            return
        }
        await new Promise((resolve) => setTimeout(resolve, 10))
    }
    throw new Error('Timed out')
}

let devices = 0

async function saveBeforeSignIn(collection: (name: string) => any) {
    await collection('pages').createObject({
        url: 'memex.test/old',
        fullUrl: 'https://memex.test/old',
        fullTitle: 'Old page',
        domain: 'memex.test',
        hostname: 'memex.test',
        text: 'words on the old page',
    })
    await collection('annotations').createObject({
        url: 'memex.test/old/#1',
        pageUrl: 'memex.test/old',
        pageTitle: 'Old page',
        comment: 'an old note',
        createdWhen: new Date(5000),
        lastEdited: new Date(5000),
    })
    await collection('settings').createObject({
        key: 'readwise.apiKey',
        value: 'a secret',
    })
}

async function setup(server = fakeServer(), options = { saved: true }) {
    const device = `device-${++devices}`
    const extensionStorage = new MemoryBrowserStorage()
    const store = new ServerStateStore(extensionStorage)
    const auth = new SupabaseAuthService({ store, fetch: server.fetch })
    let storageManager
    let persistentStorageManager
    let engine
    const backend = new SupabasePersonalCloudBackend({
        auth,
        store,
        getStorageManager: () => storageManager,
        getPersistentStorageManager: () => persistentStorageManager,
        getDeviceId: async () => device,
        getPendingActions: () => engine?.().actionQueue.pendingActionCount ?? 0,
        listen: ({ onChange, onListening }) => {
            server.state.listeners.push(onChange)
            onListening()
            return () => {}
        },
    })
    const test = await setupBackgroundIntegrationTest({
        authServices: createAuthServices({ auth }),
        personalCloudBackend: backend,
        personalCloudMediaBackend: new SupabaseMediaBackend({ auth, backend }),
    })
    storageManager = test.storageManager
    persistentStorageManager = test.persistentStorageManager
    const { personalCloud } = test.backgroundModules
    engine = () => personalCloud
    await personalCloud.setup()

    const collection = (name: string) => storageManager.collection(name)
    const queued = () => collection('personalCloudAction').countObjects({})
    const settle = () => until(async () => (await queued()) === 0)

    // Saved before there is any server
    if (options.saved) await saveBeforeSignIn(collection)

    await auth.setServer({ url: 'http://localhost:54321', key: 'public-key' })
    const signIn = async (password = 'long password') => {
        const { result } =
            await test.backgroundModules.auth.remoteFunctions.loginWithEmailPassword(
                { email: 'test@memex.test', password },
            )
        return result
    }
    /** The engine uploads what exists by itself */
    const signInAndUpload = async () => {
        // The engine starts the upload after signIn() returns, and clears
        // `firstUpload` when it ends: a poll can miss all of it. A record of
        // the call can't be missed
        const upload = jest.spyOn(
            personalCloud as any,
            'uploadExistingIfNeeded',
        )
        await signIn()
        await until(() => upload.mock.calls.length > 0)
        await upload.mock.results[0].value
        upload.mockRestore()
        await settle()
    }
    return {
        ...test,
        server: server.state,
        fetch: server.fetch,
        auth,
        backend,
        personalCloud,
        extensionStorage,
        store,
        collection,
        queued,
        settle,
        signIn,
        signInAndUpload,
    }
}

describe('sync to a Supabase server', () => {
    it('sends nothing until someone has signed in', async () => {
        const { server } = await setup()

        expect(server.records.size).toBe(0)
    })

    it('reports a wrong password to the sign-in screen', async () => {
        const { signIn } = await setup()

        expect(await signIn('wrong')).toEqual({
            status: 'error',
            reason: 'wrong-password',
        })
    })

    it('uploads what already exists at the first sign-in', async () => {
        const { server, signInAndUpload, store } = await setup()

        await signInAndUpload()

        const page = server.records.get('pages "memex.test/old"')
        expect(page).toMatchObject({ fullUrl: 'https://memex.test/old' })
        expect(page.text).toBeUndefined()
        expect(page.terms).toBeUndefined()
        expect(server.texts.get('memex.test/old')).toBe('words on the old page')
        expect(
            server.records.get('annotations "memex.test/old/#1"'),
        ).toMatchObject({ comment: 'an old note', createdWhen: 5000 })
        expect([...server.records.keys()].join()).not.toContain('readwise')
        const state = await store.load()
        expect(state.error).toBeUndefined()
        expect(JSON.stringify(state)).not.toContain('long password')
    })

    it('sends later changes through the sync engine', async () => {
        const { server, signInAndUpload, settle, collection, backend } =
            await setup()
        await signInAndUpload()

        await collection('locators').createObject({
            id: 7,
            normalizedUrl: 'memex.test/old',
            location: 'https://memex.test/old',
        })
        await settle()
        const key = 'locators ["memex.test/old","https://memex.test/old"]'
        expect(server.records.get(key)).toMatchObject({ id: 7 })

        await collection('locators').deleteOneObject({ id: 7 })
        await settle()
        expect(server.records.get(key)).toBeNull()
        expect(await backend.needsFirstUpload()).toBe(false)
    })

    it('sends a space being moved inside another', async () => {
        const { server, signInAndUpload, settle, backgroundModules } =
            await setup()
        await signInAndUpload()
        const { customLists } = backgroundModules
        for (const id of [1, 2]) {
            await customLists.createCustomList({ id, name: `space ${id}` })
        }

        await customLists.updateListTreeParent({
            localListId: 2,
            parentListId: 1,
        })
        await settle()

        expect(server.records.get('customListTrees [2]')).toMatchObject({
            listId: 2,
            parentListId: 1,
        })

        // Deleting the outer space takes the one inside it too
        await backgroundModules.contentSharing.deleteListAndAllAssociatedData({
            localListId: 1,
        })
        await settle()

        for (const id of [1, 2]) {
            expect(server.records.get(`customLists ${id}`)).toBeNull()
            expect(server.records.get(`customListTrees [${id}]`)).toBeNull()
        }
    })

    it('keeps changes queued while the server is down', async () => {
        const {
            server,
            signInAndUpload,
            settle,
            queued,
            collection,
            store,
            backgroundModules,
        } = await setup()
        await signInAndUpload()
        jest.spyOn(console, 'error').mockImplementation(() => {})

        server.down = true
        await collection('bookmarks').createObject({
            url: 'memex.test/old',
            time: 1,
        })
        await until(async () => !!(await store.load()).error)
        expect(await queued()).toBe(1)

        server.down = false
        await backgroundModules.personalCloud.actionQueue.forcePendingActionsRetry()
        await settle()
        expect(server.records.has('bookmarks "memex.test/old"')).toBe(true)
        expect((await store.load()).error).toBeUndefined()
    })

    it('sends a push which the server cannot save in time in smaller parts', async () => {
        const server = fakeServer()
        server.state.pushLimit = 2
        const { signInAndUpload, collection, queued, store } =
            await setup(server)
        const urls = [1, 2, 3, 4, 5].map((n) => `memex.test/${n}`)
        for (const url of urls) {
            await collection('bookmarks').createObject({ url, time: 1 })
        }
        await signInAndUpload()

        for (const url of urls) {
            expect(server.state.records.has(`bookmarks "${url}"`)).toBe(true)
        }
        expect(await queued()).toBe(0)
        expect((await store.load()).error).toBeUndefined()
    })

    it('asks the server to finish copying what was shared', async () => {
        const server = fakeServer()
        server.state.toShare = 3
        const { signInAndUpload } = await setup(server)
        await signInAndUpload()

        expect(server.state.toShare).toBe(0)
        expect(server.state.shareRequests).toBeGreaterThanOrEqual(3)
    })

    it('asks for smaller parts where one takes too long', async () => {
        const server = fakeServer()
        server.state.toShare = 2
        server.state.shareLimit = 200
        const { signInAndUpload } = await setup(server)
        await signInAndUpload()

        expect(server.state.toShare).toBe(0)
        expect(server.state.shareSizes).toContain(125)
    })

    it('uploads all the same where copying fails', async () => {
        const server = fakeServer()
        server.state.toShare = 1
        server.state.shareLimit = 0
        const { signInAndUpload, queued, store } = await setup(server)
        await signInAndUpload()

        expect(await queued()).toBe(0)
        expect((await store.load()).error).toContain('not fully copied')
    })

    it('still sends to a server without that step', async () => {
        const server = fakeServer()
        server.state.toShare = null
        const { signInAndUpload, queued, store } = await setup(server)
        await signInAndUpload()

        expect(await queued()).toBe(0)
        expect((await store.load()).error).toBeUndefined()
    })

    it('uploads everything again if the server has been reset', async () => {
        const { server, signInAndUpload, backend } = await setup()
        await signInAndUpload()

        server.records.clear()
        server.lastSeq = 0

        expect(await backend.needsFirstUpload()).toBe(true)
    })

    it('sends everything once more after an earlier build', async () => {
        const { backend, signInAndUpload, server } = await setup()
        await signInAndUpload()
        const checkpoints = (backend as any).checkpoints
        const marker = `uploaded:http://localhost:54321:user-1`
        const row = await checkpoints.get(marker)
        await checkpoints.delete(marker)
        await checkpoints.put({ ...row, consumer: marker.replace('ed:', ':') })

        expect(await backend.needsFirstUpload()).toBe(true)
        await backend.markFirstUploadQueued()
        expect(await backend.needsFirstUpload()).toBe(false)
    })

    it('uses a recoverable marker while the first upload is only partly queued', async () => {
        const { backend, signIn } = await setup()
        await signIn()

        expect(await backend.needsFirstUpload()).toBe(true)
        const checkpoints = (backend as any).checkpoints
        const marker = 'uploaded:http://localhost:54321:user-1'
        expect(await checkpoints.get(`started:${marker}`)).toBeTruthy()
        expect(await backend.needsFirstUpload()).toBe(true)

        await backend.markFirstUploadQueued()

        expect(await checkpoints.get(`started:${marker}`)).toBeUndefined()
        expect(await checkpoints.get(marker)).toBeTruthy()
        expect(await backend.needsFirstUpload()).toBe(false)
    })

    it('does not let a completed marker hide a first-upload batch failure', async () => {
        const context = await setup()
        await context.signInAndUpload()

        const db = (context.storageManager.backend as any).dexieInstance
        await db.table('annotations').bulkAdd(
            Array.from({ length: 101 }, (_, index) => ({
                url: `memex.test/queued-${index}`,
                pageUrl: `memex.test/queued-${index}`,
                pageTitle: 'Queued page',
                comment: 'Queued note',
                createdWhen: new Date(5000),
                lastEdited: new Date(5000),
            })),
        )

        // A reset starts a new first-upload attempt while the old completion
        // marker is still present.
        context.server.records.clear()
        context.server.lastSeq = 0
        expect(await context.backend.needsFirstUpload()).toBe(true)

        let batches = 0
        jest.spyOn(
            context.personalCloud as any,
            'queuePush',
        ).mockImplementation(async () => {
            batches++
            if (batches === 2) {
                throw new Error('worker stopped between first-upload batches')
            }
        })

        await (context.personalCloud as any).uploadExistingIfNeeded()
        expect(batches).toBe(2)
        expect(await context.backend.needsFirstUpload()).toBe(true)
    })

    it('sends changes made before signing in, as the engine queued them', async () => {
        const first = await setup()
        await first.signInAndUpload()
        const second = await setup({ state: first.server, fetch: first.fetch })
        await second.collection('annotations').createObject({
            url: 'memex.test/old/#2',
            pageUrl: 'memex.test/old',
            comment: 'only on the second device',
            createdWhen: new Date(6000),
            lastEdited: new Date(6000),
        })

        await second.signInAndUpload()

        expect(
            first.server.records.get('annotations "memex.test/old/#2"'),
        ).toMatchObject({ comment: 'only on the second device' })
    })

    it('does not tell Memex who signed in', async () => {
        const fetch = jest.spyOn(globalThis, 'fetch')
        await checkStripePlan('test@memex.test', {} as any)
        expect(fetch).not.toHaveBeenCalled()
        fetch.mockRestore()
    })

    it('brings everything to a second device, and later changes', async () => {
        const first = await setup()
        await first.signInAndUpload()
        const second = await setup(
            { state: first.server, fetch: first.fetch },
            { saved: false },
        )
        await second.signInAndUpload()

        const find = (name: string, where: object) =>
            second.collection(name).findObject<any>(where)
        const note = { url: 'memex.test/old/#1' }
        await until(async () => !!(await find('annotations', note)))
        expect(await find('annotations', note)).toMatchObject({
            comment: 'an old note',
            createdWhen: new Date(5000),
        })
        expect(await find('pages', { url: 'memex.test/old' })).toMatchObject({
            fullUrl: 'https://memex.test/old',
            text: 'words on the old page',
        })

        // A note edited, a counter-keyed record added, then both removed
        await first
            .collection('annotations')
            .updateOneObject(note, { comment: 'edited' })
        await first.collection('locators').createObject({
            id: 7,
            normalizedUrl: 'memex.test/old',
            location: 'https://memex.test/old',
        })
        await first.settle()
        await until(
            async () =>
                !!(await find('locators', {
                    normalizedUrl: 'memex.test/old',
                })),
        )
        expect(await find('annotations', note)).toMatchObject({
            comment: 'edited',
        })

        await first.collection('annotations').deleteOneObject(note)
        await first.collection('locators').deleteOneObject({ id: 7 })
        await first.settle()
        await until(
            async () =>
                !(await find('locators', {
                    normalizedUrl: 'memex.test/old',
                })),
        )
        expect(await find('annotations', note)).toBeNull()
        // What was downloaded is not sent back
        expect(await second.queued()).toBe(0)
    })

    // 1500 rows are slow to apply when other suites are running
    it('counts every change still to download', async () => {
        const server = fakeServer()
        for (let i = 1; i <= 1500; i++) {
            server.state.rows.set(`pages ${i}`, {
                version: ++server.state.version,
                collection: 'pages',
                key: `other.test/${i}`,
                deleted: true,
                data: null,
                device_id: 'another-device',
            })
        }
        const second = await setup(server, { saved: false })
        await second.signIn()

        expect(await second.backend.countPendingUpdates({})).toBe(1500)
        second.backend.triggerSyncContinuation()
        // However long it takes, as long as it keeps getting somewhere
        let left = 1500
        let movedAt = Date.now()
        while (left > 0) {
            await new Promise((resolve) => setTimeout(resolve, 200))
            const now = await second.backend.countPendingUpdates({})
            if (now < left) {
                left = now
                movedAt = Date.now()
            }
            expect(Date.now() - movedAt).toBeLessThan(30000)
        }
        // Only a guard against a run which never ends
    }, 900000)

    it('acknowledges a file when the server copy is missing', async () => {
        const { backend, server, signInAndUpload } = await setup()
        await signInAndUpload()
        server.rows.clear()
        server.rows.set('media', {
            version: ++server.version,
            collection: ':media',
            key: ['htmlBody', 'memex.test/old'],
            deleted: false,
            data: { path: 'user-1/htmlBody/abc' },
            device_id: 'another-device',
        })
        // One pass, without waiting to be told of a change
        const download = async () => {
            const access = await (backend as any).deps.auth.getAccess()
            for await (const _ of (backend as any).download(access)) {
            }
        }

        server.fileError = {
            status: 400,
            body: { statusCode: '403', message: 'jwt expired' },
        }
        await expect(download()).rejects.toThrow('jwt expired')
        expect(await backend.countPendingUpdates()).toBe(1)

        server.fileError = {
            status: 400,
            body: { statusCode: '404', error: 'not_found' },
        }
        await download()
        expect(await backend.countPendingUpdates()).toBe(0)
    })

    it('sends a file again after a failure, unless the server refused it', async () => {
        const { collection, server, settle, signInAndUpload } = await setup()
        await signInAndUpload()
        const savePage = async (site: string) => {
            await collection('favIcons').createObject({
                hostname: site,
                favIcon: 'data:,icon',
            })
            await collection('pages').createObject({
                url: `${site}/page`,
                fullUrl: `https://${site}/page`,
                domain: site,
                hostname: site,
                fullTitle: site,
            })
            await settle()
        }
        const iconsSent = () =>
            server.uploads.filter((path) => path.includes('/favIcon/'))
        const before = iconsSent().length

        server.uploadError = {
            status: 400,
            body: { statusCode: '413', message: 'too large' },
        }
        await savePage('refused.test')
        server.uploadError = { status: 500, body: { message: 'broken' } }
        await savePage('failed.test')
        expect(iconsSent().length).toBe(before)

        server.uploadError = null
        await savePage('later.test')
        const expected = await Promise.all(
            ['failed.test', 'later.test'].map((site) =>
                mediaPath('user-1', 'favIcon', site),
            ),
        )
        expect(iconsSent().slice(before).sort()).toEqual(expected.sort())
    })

    it('retries media record notifications without another page overwrite', async () => {
        const { auth, backend, server, signIn } = await setup(undefined, {
            saved: false,
        })
        const media = new SupabaseMediaBackend({ auth, backend })
        await signIn()
        const path = await mediaPath('user-1', 'favIcon', 'retry.test')

        server.pushError = { status: 500, body: { message: 'broken' } }
        await expect(
            media.uploadToMedia({
                deviceId: 'device',
                mediaPath: '',
                mediaObject: 'data:,icon',
                changeInfo: { type: 'favIcon', hostname: 'retry.test' },
            }),
        ).resolves.toBeUndefined()
        expect(server.uploads).toContain(path)
        expect(server.records.has(':media ["favIcon","retry.test"]')).toBe(
            false,
        )

        await backend.pushUpdates([])

        expect(server.records.get(':media ["favIcon","retry.test"]')).toEqual({
            path,
        })
    })

    it('serializes concurrent record pushes so device sequences cannot collide', async () => {
        const { backend, server, signIn } = await setup(undefined, {
            saved: false,
        })
        await signIn()
        server.pushDelayMs = 10

        const update = (url: string) => ({
            type: PersonalCloudUpdateType.Overwrite,
            schemaVersion: new Date(),
            deviceId: 'device',
            collection: 'bookmarks',
            object: { url, time: 1 },
        })
        await Promise.all([
            backend.pushUpdates([update('first.test')]),
            backend.pushUpdates([update('second.test')]),
        ])

        expect(server.lastSeq).toBe(2)
        expect(server.records.has('bookmarks "first.test"')).toBe(true)
        expect(server.records.has('bookmarks "second.test"')).toBe(true)
    })

    it('binds PDF upload tokens to the signed-in account and retries their notification', async () => {
        const { auth, backend, server, signIn } = await setup(undefined, {
            saved: false,
        })
        const pdf = new SupabasePdfUploads({ auth, backend })
        await signIn()
        const tokenResult = await pdf.getUploadToken({ uploadId: 'pdf-1' })
        expect(tokenResult.error).toBeNull()
        expect(tokenResult.token).toContain('"uploadId":"pdf-1"')

        expect(
            await pdf.uploadPdfContent({
                token: 'other-user:pdf-1',
                content: new Blob(['%PDF-']),
            }),
        ).toEqual({ error: 'not-authenticated' })

        server.pushError = { status: 500, body: { message: 'broken' } }
        await expect(
            pdf.uploadPdfContent({
                token: tokenResult.token,
                content: new Blob(['%PDF-']),
            }),
        ).resolves.toEqual({ error: null })
        const path = await mediaPath('user-1', 'pdf', 'pdf-1')
        expect(server.uploads).toContain(path)
        expect(server.records.has(':media ["pdf","pdf-1"]')).toBe(false)

        await backend.pushUpdates([])

        expect(server.records.get(':media ["pdf","pdf-1"]')).toEqual({ path })
    })

    it('removes the stored PDF of a deleted page', async () => {
        const {
            collection,
            server,
            settle,
            signInAndUpload,
            backgroundModules,
        } = await setup()
        await signInAndUpload()
        await collection('pages').createObject({
            url: 'memex.test/paper.pdf',
            fullUrl: 'https://memex.test/paper.pdf',
            domain: 'memex.test',
            hostname: 'memex.test',
            fullTitle: 'paper',
        })
        await collection('locators').createObject({
            id: 8,
            normalizedUrl: 'memex.test/paper.pdf',
            locationScheme: LocationSchemeType.UploadStorage,
            location: 'upload-1',
        })
        await settle()

        const { persistentStorage } = backgroundModules.pages
        await persistentStorage.putPageVersion({
            id: 'copy-1',
            normalizedUrl: 'memex.test/paper.pdf',
            textHash: 'hash',
            capturedAt: new Date(),
            title: 'paper',
            text: 'words',
            archive: null,
            pending: 1,
        })

        await backgroundModules.search.remoteFunctions.delPages([
            'https://memex.test/paper.pdf',
        ])
        await settle()

        expect(
            await persistentStorage.getPageVersions('memex.test/paper.pdf'),
        ).toEqual([])
        expect(server.removed).toContain(
            await mediaPath('user-1', 'pdf', 'upload-1'),
        )
    })

    it('fetches a file which a page here lacks', async () => {
        const { backend, server, signInAndUpload } = await setup()
        await signInAndUpload()
        server.rows.clear()
        const file = (kind: string, id: string) =>
            server.rows.set(id, {
                version: ++server.version,
                collection: ':media',
                key: [kind, id],
                deleted: false,
                data: { path: `user-1/${kind}/${id.length}` },
                device_id: 'another-device',
            })
        file('htmlBody', 'memex.test/old')
        file('htmlBody', 'memex.test/deleted-here')
        const deps = (backend as any).deps
        // As after a day, with every change already seen
        await (backend as any).checkpoints.put({
            consumer: 'pull:http://localhost:54321:user-1',
            cursor: server.version,
        })
        await (backend as any).checkpoints
            .where('consumer')
            .startsWith('checked:')
            .delete()

        const found: any[] = []
        for await (const { batch } of (backend as any).download(
            await deps.auth.getAccess(),
        )) {
            found.push(...batch.map((update) => update.where))
        }

        expect(found).toEqual([
            { normalizedUrl: 'memex.test/old', storedContentType: 'htmlBody' },
        ])
    })

    it('does not hold a device which uploaded to this account before owners were noted', async () => {
        const { backend, signInAndUpload } = await setup()
        await signInAndUpload()
        const checkpoints = (backend as any).checkpoints
        await checkpoints.delete('account')
        await checkpoints.put({
            consumer: 'uploaded:http://localhost:54321:someone-else',
            cursor: 0,
        })

        expect(await backend.otherAccount()).toBeNull()
    })

    it('holds sync when another account signs in to a used device', async () => {
        const { backend, signInAndUpload } = await setup()
        await signInAndUpload()
        const checkpoints = (backend as any).checkpoints
        const account = await checkpoints.get('account')
        await checkpoints.put({
            ...account,
            key: { account: 'elsewhere:someone', email: 'old@memex.test' },
        })

        expect(await backend.otherAccount()).toEqual({
            email: 'old@memex.test',
        })
        expect(await backend.needsFirstUpload()).toBe(false)
        await expect((backend as any).connect()).rejects.toThrow('Choose')

        await backend.addDataToAccount()

        expect(await backend.otherAccount()).toBeNull()
        expect(await backend.needsFirstUpload()).toBe(true)
    })

    it('sends everything to an account in use, after the old one is deleted', async () => {
        const server = fakeServer()
        const first = await setup(server)
        await first.signInAndUpload()
        // Another device's data is in the account
        const second = await setup(server, { saved: false })
        await second.signInAndUpload()
        expect(await second.backend.needsFirstUpload()).toBe(false)

        await second.backend.forgetAccounts()

        expect(await second.backend.needsFirstUpload()).toBe(true)
        await second.backend.markFirstUploadQueued()
        expect(await second.backend.needsFirstUpload()).toBe(false)
    })

    it('recovers local PDFs before the next account first upload', async () => {
        const context = await setup(undefined, { saved: false })
        await context.signIn()
        await context.personalCloud.waitForSync()
        await context.backend.forgetAccounts()
        const recover = jest.fn(async () => {})
        ;(context.backend as any).deps.beforeFirstUpload = recover

        expect(await context.backend.needsFirstUpload()).toBe(true)
        expect(recover).toHaveBeenCalled()
    })

    it('resumes at startup, as the original did', async () => {
        const {
            auth,
            collection,
            server,
            signInAndUpload,
            settle,
            personalCloud,
        } = await setup()
        await signInAndUpload()

        await personalCloud.options.settingStore.set('deviceId', null)
        personalCloud.deviceId = null
        await auth.announce()
        await until(() => !!personalCloud.deviceId)
        await collection('annotations').createObject({
            url: 'memex.test/old/#2',
            pageUrl: 'memex.test/old',
            comment: 'written after a restart',
            createdWhen: new Date(6000),
        })
        await settle()

        expect(personalCloud.deviceId).toBeTruthy()
        expect(JSON.stringify([...server.rows.values()])).toContain(
            'written after a restart',
        )
    })

    it('makes values safe to send', () => {
        expect(clean({ when: new Date(5), text: 'a\u0000b' })).toEqual({
            when: 5,
            text: 'ab',
        })
        expect(
            uploadedRecord('annotations', { comment: 'x', _body_terms: [] }),
        ).toEqual({ comment: 'x' })
    })

    it('only talks to another machine over https', () => {
        expect(checkServerUrl('http://localhost:54321/')).toBe(
            'http://localhost:54321',
        )
        expect(() => checkServerUrl('http://memex.example')).toThrow('https')
    })
})

describe('removing page versions', () => {
    it('keeps the row until its file is gone, so that it can be retried', async () => {
        let rows = [{ id: 'copy-1', archive_path: 'user-1/version/copy-1' }]
        const removed: string[] = []
        let storageDown = true
        const client = new SupabaseClient(
            { url: 'http://memex.test', key: 'key' },
            (async (url: string, init: RequestInit) => {
                if (url.includes('/storage/v1/object/')) {
                    if (storageDown) {
                        return new Response('{}', { status: 500 })
                    }
                    removed.push(...JSON.parse(init.body as string).prefixes)
                    return new Response('{}')
                }
                const found = rows
                if (init.method === 'DELETE') {
                    rows = []
                }
                return new Response(JSON.stringify(found))
            }) as typeof globalThis.fetch,
        )

        await expect(
            client.removePageVersion('token', 'copy-1'),
        ).rejects.toThrow()
        expect(rows).toHaveLength(1)

        storageDown = false
        await client.removePageVersion('token', 'copy-1')

        expect(removed).toEqual(['user-1/version/copy-1'])
        expect(rows).toEqual([])
    })
})
