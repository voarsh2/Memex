import {
    ExtMessage,
    packMessage,
    unpackMessage,
    validMessage,
} from '@worldbrain/memex-common/ts/authentication/auth-sync'
import {
    loginWithExtTokenHandler,
    sendTokenToExtHandler,
    SyncedAuth,
} from './auth-sync'
import type ServerAuthService from './server'

/** Kept while signed out here on purpose, so as not to be signed back in */
export const SIGNED_OUT_KEY = 'memex.signedOutHere'
/** When this app was last signed in, to compare with the extension's log out */
export const SIGNED_IN_AT_KEY = 'memex.signedInAt'

/**
 * One sign-in for this app and the extension, whichever is signed in first, as
 * with memex.social. The extension adds public/web-app-bridge.js to the address
 * it has for this app, in frames too, and the two talk through that
 */
export function connectToExtension(auth: ServerAuthService) {
    let nextId = 0
    const waiting = new Map<number, (response: unknown) => void>()
    const toExtension = (message: object) =>
        window.postMessage(
            { to: 'memex-extension', ...message },
            window.location.origin,
        )

    const send = async (message: ExtMessage, _?: string, payload?: string) => {
        const id = ++nextId
        const response = new Promise<unknown>((resolve) =>
            waiting.set(id, resolve),
        )
        toExtension({ id, body: packMessage(message, payload) })
        const packed = await response
        return validMessage(packed) ? unpackMessage(packed) : null
    }

    let signedOutAt: number | undefined

    const sync = async () => {
        await auth.waitForAuthReady()
        // The extension's sign-out is this app's own doing, which finishes it
        if (auth.loggingOut) {
            return
        }
        if (auth.getCurrentUserReference()) {
            // The extension may have logged out, or deleted the account
            if (
                (await auth.leaveIfSignedOutSince(signedOutAt)) ||
                (await auth.leaveIfAccountGone())
            ) {
                return
            }
            await sendTokenToExtHandler(auth, '', send)
        } else if (!window.localStorage.getItem(SIGNED_OUT_KEY)) {
            await loginWithExtTokenHandler(auth, '', send)
        }
    }
    let present = false
    let last: Promise<void> = Promise.resolve()
    // One at a time, so that only one code is asked for
    const syncNext = () => {
        if (present) {
            last = last.then(sync).catch((err) => console.error(err))
        }
    }

    window.addEventListener('message', ({ source, data }) => {
        if (source !== window || data?.from !== 'memex-extension') {
            return
        }
        if (data.type === 'response') {
            waiting.get(data.id)?.(data.response)
            waiting.delete(data.id)
            return
        }
        present = true
        signedOutAt = data.signedOutAt
        // Nothing is handed over while the extension has just signed out
        if (!data.signedOut || auth.getCurrentUserReference()) {
            syncNext()
        }
    })
    auth.logoutExtension = async () => {
        if (present) {
            const id = ++nextId
            const done = new Promise((resolve) => waiting.set(id, resolve))
            toExtension({ id, body: 'logout' })
            await done
        }
    }
    auth.events.on('changed', syncNext)
    // In case the extension's script was here first
    toExtension({ type: 'hello' })
}
