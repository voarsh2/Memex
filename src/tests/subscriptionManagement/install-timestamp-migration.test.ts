import {
    INSTALL_TIMESTAMP_STORAGE_KEY,
    SIGNUP_TIMESTAMP_STORAGE_KEY,
} from '@worldbrain/memex-common/ts/subscriptions/constants'
import { enforceTrialPeriod } from '@worldbrain/memex-common/ts/subscriptions/storage'

function makeBrowserStorage(initial: Record<string, unknown> = {}) {
    const values = { ...initial }
    return {
        storage: {
            local: {
                async get(keys: string[]) {
                    return Object.fromEntries(
                        keys
                            .filter((key) => key in values)
                            .map((key) => [key, values[key]]),
                    )
                },
                async set(items: Record<string, unknown>) {
                    Object.assign(values, items)
                },
            },
        },
        values,
    } as any
}

describe('subscription trial timestamp migration', () => {
    it('uses the extension install timestamp and persists the current key', async () => {
        const installTimestamp = Date.now() - 24 * 60 * 60 * 1000
        const browser = makeBrowserStorage({
            [INSTALL_TIMESTAMP_STORAGE_KEY]: installTimestamp,
        })

        const daysLeft = await enforceTrialPeriod(browser, undefined)

        expect(daysLeft).toBeGreaterThan(0)
        expect(browser.values[SIGNUP_TIMESTAMP_STORAGE_KEY]).toBe(
            installTimestamp,
        )
    })

    it('prefers an existing signup timestamp over the legacy install timestamp', async () => {
        const signupTimestamp = Date.now() - 2 * 24 * 60 * 60 * 1000
        const browser = makeBrowserStorage({
            [SIGNUP_TIMESTAMP_STORAGE_KEY]: signupTimestamp,
            [INSTALL_TIMESTAMP_STORAGE_KEY]: Date.now(),
        })

        await enforceTrialPeriod(browser, undefined)

        expect(browser.values[SIGNUP_TIMESTAMP_STORAGE_KEY]).toBe(
            signupTimestamp,
        )
    })
})
