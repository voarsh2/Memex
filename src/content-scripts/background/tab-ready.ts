/**
 * A content script listens some time after its page has loaded, so a request
 * sent before then is lost. This waits until the one in a tab can take them.
 */
import { runInTab } from 'src/util/webextensionRPC'
import type { InPageUIContentScriptRemoteInterface } from 'src/in-page-ui/content_script/types'

interface Waiter {
    done: () => void
    fail: (reason: Error) => void
}

const waiting = new Map<number, Set<Waiter>>()

/** A content script has said that its functions are registered */
export function announceTabReady(tabId: number) {
    waiting.get(tabId)?.forEach((waiter) => waiter.done())
}

/** Nothing will be heard from a tab which has gone */
export function announceTabClosed(tabId: number) {
    waiting
        .get(tabId)
        ?.forEach((waiter) => waiter.fail(new Error('The tab was closed')))
}

export function whenTabReady(tabId: number): Promise<void> {
    return new Promise((resolve, reject) => {
        const listeners = waiting.get(tabId) ?? new Set<Waiter>()
        waiting.set(tabId, listeners)
        const settle = (then: () => void) => {
            listeners.delete(waiter)
            if (!listeners.size) {
                waiting.delete(tabId)
            }
            then()
        }
        const waiter: Waiter = {
            done: () => settle(resolve),
            fail: (reason) => settle(() => reject(reason)),
        }
        listeners.add(waiter)
        // It may have announced itself already, which the ping finds out. If
        // it has not, the ping fails and the announcement is waited for
        runInTab<InPageUIContentScriptRemoteInterface>(tabId, {
            quietConsole: true,
        })
            .confirmTabScriptLoaded()
            .then(waiter.done, () => {})
    })
}
