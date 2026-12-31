import MemoryBrowserStorage from 'src/util/tests/browser-storage'
import { SupabaseAuthService } from '@worldbrain/memex-common/ts/sync-server/auth'
import { ServerStateStore } from '@worldbrain/memex-common/ts/sync-server/store'
import { createServerSyncRemoteFunctions } from './remote'

function setup() {
    const calls: string[] = []
    const auth = {
        deleteAccount: jest.fn(async () => void calls.push('delete')),
        accountExists: jest.fn(async () => true),
        signOut: jest.fn(async () => void calls.push('sign out')),
    }
    const invokeSyncDownload = jest.fn(async () => {})
    const countPendingDownloads = jest.fn(async () => 0)
    const keepServerCopies = jest.fn((remove: () => Promise<void>) => remove())
    const functions = createServerSyncRemoteFunctions({
        auth: auth as any,
        store: null,
        getPersonalCloud: () => ({ invokeSyncDownload }) as any,
        getOtherAccount: async () => null,
        addDataToAccount: async () => {},
        invalidatePushes: () => void calls.push('invalidate'),
        countPendingDownloads,
        keepServerCopies,
        forgetAccounts: async () => void calls.push('forget'),
        replaceDeviceData: async () => {},
    })
    return {
        calls,
        auth,
        functions,
        invokeSyncDownload,
        countPendingDownloads,
        keepServerCopies,
    }
}

describe('deleting the account', () => {
    it('drops pushes only once the account has gone', async () => {
        const { functions, calls } = setup()

        expect(await functions.deleteAccount()).toEqual({})
        expect(calls).toEqual(['delete', 'invalidate', 'forget'])
    })

    it('deletes nothing while there is more to download', async () => {
        const context = setup()
        context.countPendingDownloads.mockResolvedValue(3)

        const { error } = await context.functions.deleteAccount()

        expect(error).toContain('3 changes')
        expect(context.invokeSyncDownload).toHaveBeenCalled()
        expect(context.calls).toEqual([])
    })

    it('keeps everything as it was when the server refuses', async () => {
        const { functions, calls, auth } = setup()
        auth.deleteAccount.mockRejectedValue(new Error('Could not delete'))

        expect(await functions.deleteAccount()).toEqual({
            error: 'Could not delete',
        })
        expect(calls).toEqual([])
    })

    it('keeps the account when its files could not all be brought here', async () => {
        const { functions, calls, keepServerCopies } = setup()
        keepServerCopies.mockRejectedValue(new Error('archive-1: offline'))

        expect(await functions.deleteAccount()).toEqual({
            error: 'archive-1: offline',
        })
        expect(calls).toEqual([])
    })

    it('finishes when only the answer was lost', async () => {
        const { functions, calls, auth } = setup()
        auth.deleteAccount.mockRejectedValue(new Error('Failed to fetch'))
        auth.accountExists.mockResolvedValue(false)

        expect(await functions.deleteAccount()).toEqual({})
        expect(calls).toEqual(['sign out', 'invalidate', 'forget'])
    })
})

describe('the sign-in', () => {
    async function signedIn(expiresIn: number) {
        const status = { user: 200, userError: '', refresh: 200 }
        const fetch = (async (url: string) => {
            const code = url.includes('grant_type=refresh_token')
                ? status.refresh
                : url.endsWith('/user')
                  ? status.user
                  : 200
            const body = {
                access_token: 'token',
                refresh_token: 'refresh',
                expires_in: expiresIn,
                user: { id: 'user-1', email: 'test@memex.test' },
            }
            const refused = url.endsWith('/user')
                ? { error_code: status.userError }
                : {}
            return new Response(JSON.stringify(code < 300 ? body : refused), {
                status: code,
            })
        }) as typeof globalThis.fetch
        const store = new ServerStateStore(new MemoryBrowserStorage())
        const auth = new SupabaseAuthService({ store, fetch })
        await auth.setServer({ url: 'http://localhost:54321', key: 'key' })
        await auth.loginWithEmailAndPassword('test@memex.test', 'password')
        return { auth, store, status }
    }

    it('has gone once the server knows no such user', async () => {
        const { auth, status } = await signedIn(3600)
        status.user = 403
        status.userError = 'user_not_found'

        expect(await auth.accountExists()).toBe(false)
    })

    it('is kept when only the session is refused', async () => {
        const { auth, status } = await signedIn(3600)
        status.user = 403
        status.userError = 'session_not_found'

        expect(await auth.accountExists()).toBe(true)
    })

    it.each([408, 429, 500])('is kept through a %i', async (code) => {
        const { auth, status } = await signedIn(3600)
        status.user = code

        expect(await auth.accountExists()).toBe(true)
    })

    it('is kept when a renewal is rate limited', async () => {
        const { auth, store, status } = await signedIn(0)
        status.refresh = 429

        expect(await auth.accountExists()).toBe(true)
        expect((await store.load()).session).toBeDefined()
    })

    it('notes a log out on purpose, and not a refused renewal', async () => {
        const first = await signedIn(3600)
        await first.auth.signOut()
        expect((await first.store.load()).signedOutAt).toEqual(
            expect.any(Number),
        )

        const second = await signedIn(0)
        second.status.refresh = 400
        await second.auth.accountExists()
        expect(await second.store.load()).not.toHaveProperty('signedOutAt')
        expect((await second.store.load()).session).toBeUndefined()
    })
})
