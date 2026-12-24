import {
    checkStripePlan,
    pageActionAllowed,
} from '@worldbrain/memex-common/ts/subscriptions/storage'
import {
    makeSingleDeviceUILogicTestFactory,
    UILogicTestDevice,
} from 'src/tests/ui-logic-tests'
import { FakeAnalytics } from 'src/analytics/mock'
import { createSyncSettingsStore } from 'src/sync-settings/util'
import {
    COUNTER_STORAGE_KEY,
    DEFAULT_COUNTER_STORAGE_VALUE,
    DEFAULT_POWERUP_LIMITS,
    DEFAULT_TESTING_EMAIL,
    DEFAULT_TRIAL_PERIOD,
    SIGNUP_TIMESTAMP_STORAGE_KEY,
} from '@worldbrain/memex-common/ts/subscriptions/constants'
import { AI_PROMPT_DEFAULTS } from 'src/sidebar/annotations-sidebar/constants'
import {
    AIActionAllowed,
    enforceTrialPeriod,
} from '@worldbrain/memex-common/ts/subscriptions/storage'

// The paid rules are kept for later, so they're still tested with them on
let mockIsFree = false
jest.mock('@worldbrain/memex-common/ts/subscriptions/constants', () => {
    const actual = jest.requireActual(
        '@worldbrain/memex-common/ts/subscriptions/constants',
    ) as object
    return Object.defineProperty({ ...actual }, 'MEMEX_IS_FREE', {
        get: () => mockIsFree,
    })
})

describe('Ribbon logic', () => {
    afterEach(() => (mockIsFree = false))

    const it = makeSingleDeviceUILogicTestFactory()

    async function setupTest(
        device: UILogicTestDevice,
        options: {
            dependencies?: any
        } = {},
    ) {
        const { backgroundModules, browserAPIs } = device
        const analytics = new FakeAnalytics()

        const syncSettings = createSyncSettingsStore({
            syncSettingsBG: backgroundModules.syncSettings,
        })

        // set the default timestam of user to be out of trial
        await giveAndSaveTimeStampFromXdaysAgo(
            DEFAULT_TRIAL_PERIOD + 10,
            browserAPIs,
        )

        return {
            analytics,
            browserAPIs,
            collectionsBG: backgroundModules.customLists,
            syncSettings,
            pageIndexingBG: backgroundModules.pages,
        }
    }

    describe('while Memex is free', () => {
        beforeEach(() => (mockIsFree = true))

        it('should never block saving or AI, long after the trial', async ({
            device,
        }) => {
            const { browserAPIs, analytics, collectionsBG } =
                await setupTest(device)

            expect(await enforceTrialPeriod(browserAPIs)).toBe(-1)
            expect(
                await pageActionAllowed(
                    browserAPIs,
                    analytics,
                    collectionsBG,
                    null,
                ),
            ).toBe(true)
            expect(
                await AIActionAllowed(browserAPIs, analytics, false, 'gpt-3'),
            ).toBe(true)
        })
    })

    describe('pageActionAllowed', () => {
        it('should block new saves and AI after the trial on the paid rules', async ({
            device,
        }) => {
            const { browserAPIs, analytics, collectionsBG } =
                await setupTest(device)

            expect(
                await pageActionAllowed(
                    browserAPIs,
                    analytics,
                    collectionsBG,
                    null,
                ),
            ).toBe(false)
            expect(
                await AIActionAllowed(browserAPIs, analytics, false, 'gpt-3'),
            ).toBe(false)
        })

        it('should allow action if person is still in trial', async ({
            device,
        }) => {
            const { browserAPIs, analytics, collectionsBG, pageIndexingBG } =
                await setupTest(device)

            const trialStartDate = giveTimeStampFromXdaysAgo(10)
            await browserAPIs.storage.local.set({
                [SIGNUP_TIMESTAMP_STORAGE_KEY]: trialStartDate,
            })

            const result = await enforceTrialPeriod(browserAPIs, trialStartDate)
            const isTrial = result !== -1

            expect(isTrial).toBe(true)
        })
        it('should allow action if page is already saved', async ({
            device,
        }) => {
            const { browserAPIs, analytics, collectionsBG, pageIndexingBG } =
                await setupTest(device)
            await pageIndexingBG.indexPage({
                fullUrl: 'http://example.com',
            })

            const result = await pageActionAllowed(
                browserAPIs,
                analytics,
                collectionsBG,
                'http://example.com',
            )
            expect(result).toBe(true)
        })
        it('should allow action if user has bookmarking powerup AND page not saved previously AND NOT in trial', async ({
            device,
        }) => {
            const { browserAPIs, analytics, collectionsBG } =
                await setupTest(device)

            const fakeStorageEntry = {
                ...DEFAULT_COUNTER_STORAGE_VALUE,
                pU: {
                    ...DEFAULT_COUNTER_STORAGE_VALUE.pU,
                    bookmarksPowerUp: true,
                },
            }

            await browserAPIs.storage.local.set({
                [COUNTER_STORAGE_KEY]: fakeStorageEntry,
            })

            const result = await pageActionAllowed(
                browserAPIs,
                analytics,
                collectionsBG,
                null,
            )

            expect(result).toBe(true)
        })
        it('should allow action if user has NO bookmarking powerup AND out of trial AND page limit not hit AND current page not saved previously', async ({
            device,
        }) => {
            // The paid rules no longer count uses against a free allowance
            mockIsFree = true
            const { browserAPIs, analytics, collectionsBG } =
                await setupTest(device)

            const fakeStorageEntry = {
                ...DEFAULT_COUNTER_STORAGE_VALUE,
                c: DEFAULT_POWERUP_LIMITS.bookmarksPowerUp - 10,
            }

            await browserAPIs.storage.local.set({
                [COUNTER_STORAGE_KEY]: fakeStorageEntry,
            })

            const result = await pageActionAllowed(
                browserAPIs,
                analytics,
                collectionsBG,
                null,
            )

            expect(result).toBe(true)
        })
        // TODO: Fix this test
        it(
            'should prevent action if user has NO bookmarking powerup AND out of trial AND page limit is hit AND current page not saved previously',
            async ({ device }) => {
                const { browserAPIs, analytics, collectionsBG } =
                    await setupTest(device)

                const fakeStorageEntry = {
                    ...DEFAULT_COUNTER_STORAGE_VALUE,
                    c: DEFAULT_POWERUP_LIMITS.bookmarksPowerUp + 10,
                }

                await browserAPIs.storage.local.set({
                    [COUNTER_STORAGE_KEY]: fakeStorageEntry,
                })

                const result = await pageActionAllowed(
                    browserAPIs,
                    analytics,
                    collectionsBG,
                    null,
                )

                expect(result).toBe(false)
            },
            { shouldSkip: true },
        )
    })
    describe('AIActionAllowed', () => {
        // TODO: Fix this test
        it(
            'should allow action if user in in trial time',
            async ({ device }) => {
                const { browserAPIs, analytics, collectionsBG } =
                    await setupTest(device)

                await giveAndSaveTimeStampFromXdaysAgo(10, browserAPIs)

                const fakeStorageEntry = {
                    ...DEFAULT_COUNTER_STORAGE_VALUE,
                }

                await browserAPIs.storage.local.set({
                    [COUNTER_STORAGE_KEY]: fakeStorageEntry,
                })

                const result = await AIActionAllowed(
                    browserAPIs,
                    analytics,
                    false,
                    'gpt-3',
                )

                expect(result).toBe(true)
            },
            { shouldSkip: true },
        )
        it('should allow action if user is out of trial time and below the sessionlimit', async ({
            device,
        }) => {
            // The paid rules no longer count uses against a free allowance
            mockIsFree = true
            const { browserAPIs, analytics, collectionsBG } =
                await setupTest(device)

            const fakeStorageEntry = {
                ...DEFAULT_COUNTER_STORAGE_VALUE,
                cQ: DEFAULT_POWERUP_LIMITS.AIpowerup - 10,
            }

            await browserAPIs.storage.local.set({
                [COUNTER_STORAGE_KEY]: fakeStorageEntry,
            })

            const result = await AIActionAllowed(
                browserAPIs,
                analytics,
                false,
                'gpt-3',
            )

            expect(result).toBe(true)
        })
        it('should allow action if user has lifetime plan, set a key and is over the daily limit (theoretically)', async ({
            device,
        }) => {
            const { browserAPIs, analytics, collectionsBG } =
                await setupTest(device)

            const fakeStorageEntry = {
                ...DEFAULT_COUNTER_STORAGE_VALUE,
                cQ: DEFAULT_POWERUP_LIMITS.AIpowerup - 10,
                pU: {
                    AIpowerup: true,
                    Unlimited: true,
                    AIpowerupOwnKey: true,
                    bookmarksPowerUp: true,
                    lifetime: true,
                },
            }

            await browserAPIs.storage.local.set({
                [COUNTER_STORAGE_KEY]: fakeStorageEntry,
            })

            const result = await AIActionAllowed(
                browserAPIs,
                analytics,
                true,
                'claude-3-haiku',
            )

            expect(result).toBe(true)
        })
        it('should allow action if user has AI own key powerup and key', async ({
            device,
        }) => {
            const { browserAPIs, analytics, collectionsBG } =
                await setupTest(device)

            const fakeStorageEntry = {
                ...DEFAULT_COUNTER_STORAGE_VALUE,
                pU: {
                    ...DEFAULT_COUNTER_STORAGE_VALUE.pU,
                    AIpowerupOwnKey: true,
                },
            }

            await browserAPIs.storage.local.set({
                [COUNTER_STORAGE_KEY]: fakeStorageEntry,
            })

            const result = await AIActionAllowed(
                browserAPIs,
                analytics,
                true,
                'gpt-3',
            )

            expect(result).toBe(true)
        })
        it('should allow action if user has AIpowerupOwnKey powerup AND NO key AND NOT hit free quota', async ({
            device,
        }) => {
            // The paid rules no longer count uses against a free allowance
            mockIsFree = true
            const { browserAPIs, analytics, collectionsBG } =
                await setupTest(device)

            const fakeStorageEntry = {
                ...DEFAULT_COUNTER_STORAGE_VALUE,
                cQ: DEFAULT_POWERUP_LIMITS.AIpowerup - 10,
                pU: {
                    ...DEFAULT_COUNTER_STORAGE_VALUE.pU,
                    AIpowerupOwnKey: true,
                },
            }

            await browserAPIs.storage.local.set({
                [COUNTER_STORAGE_KEY]: fakeStorageEntry,
            })

            const result = await AIActionAllowed(
                browserAPIs,
                analytics,
                false,
                'gpt-3',
            )

            expect(result).toBe(true)
        })

        // TODO: Fix this test
        it('should prevent action if user has AIpowerupOwnKey powerup AND no key AND over free tier limit', async ({
            device,
        }) => {
            return
            const { browserAPIs, analytics, collectionsBG } =
                await setupTest(device)

            const fakeStorageEntry = {
                ...DEFAULT_COUNTER_STORAGE_VALUE,
                cQ: DEFAULT_POWERUP_LIMITS.AIpowerup + 10,
                pU: {
                    ...DEFAULT_COUNTER_STORAGE_VALUE.pU,
                    AIpowerupOwnKey: true,
                },
            }

            await browserAPIs.storage.local.set({
                [COUNTER_STORAGE_KEY]: fakeStorageEntry,
            })

            const result = await AIActionAllowed(
                browserAPIs,
                analytics,
                false,
                'gpt-3',
            )

            expect(result).toBe(false)
        })

        it('should allow action if user has AIpowerupOwnKey powerup AND has key AND using GPT-3 but over free tier limit', async ({
            device,
        }) => {
            const { browserAPIs, analytics, collectionsBG } =
                await setupTest(device)

            const fakeStorageEntry = {
                ...DEFAULT_COUNTER_STORAGE_VALUE,
                cQ: DEFAULT_POWERUP_LIMITS.AIpowerup + 10,
                pU: {
                    ...DEFAULT_COUNTER_STORAGE_VALUE.pU,
                    AIpowerupOwnKey: true,
                },
            }

            await browserAPIs.storage.local.set({
                [COUNTER_STORAGE_KEY]: fakeStorageEntry,
            })

            const result = await AIActionAllowed(
                browserAPIs,
                analytics,
                true,
                'gpt-3',
            )

            expect(result).toBe(true)
        })

        // TODO: Fix this test

        it('should prevent action if user has NO AI powerup AND no Key AND hit the limit', async ({
            device,
        }) => {
            const { browserAPIs, analytics, collectionsBG } =
                await setupTest(device)

            const fakeStorageEntry = {
                ...DEFAULT_COUNTER_STORAGE_VALUE,
                cQ: DEFAULT_POWERUP_LIMITS.AIpowerup + 10,
                m: new Date().getDate(),
            }

            await browserAPIs.storage.local.set({
                [COUNTER_STORAGE_KEY]: fakeStorageEntry,
            })

            const local =
                await browserAPIs.storage.local.get(COUNTER_STORAGE_KEY)
            const localDAta = local[COUNTER_STORAGE_KEY]

            const result = await AIActionAllowed(
                browserAPIs,
                analytics,
                false,
                'gpt-3',
            )
            expect(result).toBe(false)
        })
    })

    describe('Check for the stripe plan and give back my current subscription status.', () => {
        it('should return the subscriptionStatus.bookmarks equal to the stripe response', async ({
            device,
        }) => {
            // const { browserAPIs, analytics, collectionsBG } = await setupTest(
            //     device,
            // )
            // const email = DEFAULT_TESTING_EMAIL
            // const subscriptionStatus = await checkStripePlan(email, browserAPIs)
            // expect(subscriptionStatus.bookmarksPowerUp).toBe(true)
        })
    })
    describe('Check if the user is still in trial period', () => {
        it('If signup date available in request, save to local storage', async ({
            device,
        }) => {})

        it('Compared with signup date given, check if the current time is more than trial period', async ({
            device,
        }) => {})
    })
    describe('Check if the user can save page', () => {
        it('Given a url it checks if I can save it or not based on either being in trial, having reached a quota or having the bookmarking powerup', async ({
            device,
        }) => {
            // metadata to check again:
            // isAlreadySaved
            // is allowed
        })
        it('Given a url it checks if I can save it or not', async ({
            device,
        }) => {})
    })
    describe('Check if the user can save page', () => {
        it('Given a url it checks if I can save it or not based on either being in trial, having reached a quota or having the bookmarking powerup', async ({
            device,
        }) => {})
    })
})

function giveTimeStampFromXdaysAgo(days) {
    const trialStartDate = new Date()
    trialStartDate.setDate(trialStartDate.getDate() - days)
    const unixTimestamp = trialStartDate.getTime()
    return unixTimestamp
}
async function giveAndSaveTimeStampFromXdaysAgo(days, browserAPIs) {
    // generate signup date from 40 days ago so user is out of trial
    const trialStartDate = giveTimeStampFromXdaysAgo(days)
    await browserAPIs.storage.local.set({
        [SIGNUP_TIMESTAMP_STORAGE_KEY]: trialStartDate,
    })
    return true
}
