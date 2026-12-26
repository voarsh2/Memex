import {
    COUNTER_STORAGE_KEY,
    DEFAULT_COUNTER_STORAGE_VALUE,
    DEFAULT_TRIAL_PERIOD,
    INSTALL_TIMESTAMP_STORAGE_KEY,
    MEMEX_IS_FREE,
    SIGNUP_TIMESTAMP_STORAGE_KEY,
    TABS_RUNNING_AI_STORAGE_KEY,
} from './constants'
import { trackHitPaywall } from '../analytics/events'
import { CLOUDFLARE_WORKER_URLS } from '../content-sharing/storage/constants'
import { PremiumPlans } from '../subscriptions/availablePowerups'
import { normalizeUrl } from '../url-utils/normalize'
import { AImodels } from '../summarization/types'

export async function checkStripePlan(email, browserAPIs: typeof chrome) {
    // Nothing to look up, and the address must not leave for Memex's servers
    if (MEMEX_IS_FREE) {
        return {
            AIpowerup: true,
            AIpowerupOwnKey: true,
            bookmarksPowerUp: true,
            lifetime: true,
        }
    }

    const isStaging =
        process.env.REACT_APP_FIREBASE_PROJECT_ID?.includes('staging') ||
        process.env.NODE_ENV === 'development'

    const baseUrl = isStaging
        ? CLOUDFLARE_WORKER_URLS.staging
        : CLOUDFLARE_WORKER_URLS.production
    const url = `${baseUrl}` + '/stripe-subscriptions'

    const response = await fetch(url, {
        method: 'POST',
        headers: {},
        body: JSON.stringify({
            email,
        }),
    })

    const subscriptionStatus = await response.json()
    await browserAPIs.storage.local.set({
        [COUNTER_STORAGE_KEY]: {
            pU: subscriptionStatus.status,
        },
    })

    const activatedPowerUps = {
        AIpowerup:
            subscriptionStatus.status.AIpowerup ||
            subscriptionStatus.status.Unlimited,
        AIpowerupOwnKey:
            subscriptionStatus.status.AIpowerupOwnKey ||
            subscriptionStatus.status.Unlimited,
        bookmarksPowerUp:
            subscriptionStatus.status.bookmarksPowerUp ||
            subscriptionStatus.status.Unlimited,
        lifetime: subscriptionStatus.status.lifetime,
    }

    return activatedPowerUps
}

export async function enforceTrialPeriod(
    browserAPIs: typeof chrome,
    signupDate?,
) {
    let signupTimestamp

    if (signupDate) {
        signupTimestamp = signupDate
        await browserAPIs.storage.local.set({
            [SIGNUP_TIMESTAMP_STORAGE_KEY]: signupDate,
        })
    } else {
        const signupTimestampData = await browserAPIs.storage.local.get([
            SIGNUP_TIMESTAMP_STORAGE_KEY,
            INSTALL_TIMESTAMP_STORAGE_KEY,
        ])
        signupTimestamp =
            signupTimestampData[SIGNUP_TIMESTAMP_STORAGE_KEY] ??
            signupTimestampData[INSTALL_TIMESTAMP_STORAGE_KEY]

        if (!signupTimestamp) {
            console.error('Install timestamp not found!')
            return -1
        }

        // Persist the migrated value under the key used by this code path so
        // subsequent checks do not need to repeat the fallback lookup.
        if (signupTimestampData[SIGNUP_TIMESTAMP_STORAGE_KEY] == null) {
            await browserAPIs.storage.local.set({
                [SIGNUP_TIMESTAMP_STORAGE_KEY]: signupTimestamp,
            })
        }
    }

    const currentTime = new Date().getTime()
    const trialPeriodInMillis = DEFAULT_TRIAL_PERIOD * 24 * 60 * 60 * 1000 // Convert days to milliseconds
    const timeElapsed = currentTime - signupTimestamp

    if (timeElapsed < trialPeriodInMillis) {
        const remainingTime = trialPeriodInMillis - timeElapsed
        const remainingDays = Math.ceil(remainingTime / (24 * 60 * 60 * 1000))
        return remainingDays // Return the remaining days if the trial is still active
    } else {
        return -1 // Return -1 if the trial period has expired
    }
}

export async function pageActionAllowed(
    browserAPIs: typeof chrome,
    analyticsBG,
    collectionsBG: any,
    pageToCheck?: string | null,
    onlyCheckNoUpdate?: boolean,
): Promise<boolean> {
    let isAlreadySaved: boolean

    if (pageToCheck != null) {
        isAlreadySaved =
            (await collectionsBG.findPageByUrl(normalizeUrl(pageToCheck))) !=
            null
    }

    if (isAlreadySaved) {
        return true
    }

    const allowed = await checkStatus('bookmarksPowerUp', browserAPIs)

    if (allowed) {
        return true
    } else {
        if (analyticsBG) {
            try {
                // TODO ANALYTICS: add metadata about daily or monthly quota
                await trackHitPaywall(analyticsBG, { type: 'pagesLimit' })
            } catch (error) {}
        }
        return false
    }
}

export async function AIActionAllowed(
    browserAPIs: typeof chrome,
    analyticsBG,
    hasKey: boolean,
    AImodel?: AImodels,
): Promise<Boolean> {
    // if (process.env.NODE_ENV === 'development') {
    //     return false
    // }

    if (!MEMEX_IS_FREE && AImodel === 'gpt-4o' && !hasKey) {
        return false
    }
    const allowed = await checkStatus('AIpowerup', browserAPIs, AImodel, hasKey)

    if (allowed) {
        return true
    } else {
        if (analyticsBG) {
            try {
                await trackHitPaywall(analyticsBG, { type: 'aiLimit' })
            } catch (error) {}
        }
        return false
    }
}

export async function downloadMemexDesktop(getSystemArchAndOS) {
    const OS = getSystemArchAndOS.os
    const arch = getSystemArchAndOS.arch

    const isStaging =
        process.env.REACT_APP_FIREBASE_PROJECT_ID?.includes('staging') ||
        process.env.NODE_ENV === 'development'

    const baseUrl = isStaging
        ? CLOUDFLARE_WORKER_URLS.staging
        : CLOUDFLARE_WORKER_URLS.production

    const response = await fetch(baseUrl + '/download_memex_desktop', {
        method: 'POST',
        body: JSON.stringify({
            OS: OS,
            arch: arch,
        }),
        headers: { 'Content-Type': 'application/json' },
    })

    let responseContent = await response.json()
    return responseContent.downloadUrl
}
export async function updateTabAISessions(
    browserAPIs: typeof chrome | any,
    tabIdToRemove?: number,
) {
    const existingTabAISessions = await browserAPIs.storage.local.get(
        TABS_RUNNING_AI_STORAGE_KEY,
    )
    const existingActiveTabs =
        existingTabAISessions[TABS_RUNNING_AI_STORAGE_KEY]

    let finalActiveTabs = []
    let tabId = null

    if (tabIdToRemove) {
        finalActiveTabs =
            existingActiveTabs?.filter((id: number) => id !== tabIdToRemove) ??
            []
    } else {
        const tabs = await browserAPIs.tabs.query({
            active: true,
            currentWindow: true,
        })
        tabId = tabs[0]?.id
        if (existingActiveTabs === undefined) {
            finalActiveTabs = [tabId]
        } else if (existingActiveTabs.includes(tabId)) {
            return true
        } else {
            finalActiveTabs = [...existingActiveTabs, tabId]
        }
    }

    // Save the updated list of active AI tabs to local storage
    await browserAPIs.storage.local.set({
        [TABS_RUNNING_AI_STORAGE_KEY]: finalActiveTabs,
    })
}

async function checkStatus(
    feature: PremiumPlans,
    browserAPIs: typeof chrome,
    model?: AImodels,
    hasKey?: boolean,
) {
    if (MEMEX_IS_FREE) {
        return true
    }

    const currentStatusStorageRaw =
        await browserAPIs.storage.local.get(COUNTER_STORAGE_KEY)

    let currentStatusStorage =
        currentStatusStorageRaw[COUNTER_STORAGE_KEY] ??
        DEFAULT_COUNTER_STORAGE_VALUE

    const currentStatus =
        currentStatusStorage != null
            ? currentStatusStorage
            : DEFAULT_COUNTER_STORAGE_VALUE

    if (currentStatus.pU?.Unlimited || currentStatus.pU?.lifetime) {
        return true
    }

    if (feature === 'bookmarksPowerUp') {
        const hasBookmarkPowerUp = currentStatus.pU?.bookmarksPowerUp ?? false

        if (hasBookmarkPowerUp) {
            return true
        }
    }
    if (feature === 'AIpowerup') {
        const hasBYOK = currentStatus.pU?.AIpowerupOwnKey ?? false
        const hasAIPowerUp = currentStatus.pU?.AIpowerup ?? false
        if (!hasKey && hasBYOK && !hasAIPowerUp) {
            return false
        }
        if (hasKey && (hasBYOK || hasAIPowerUp)) {
            return true
        }

        if (hasAIPowerUp) {
            return true
        }
    }

    const isTrialPeriod = (await enforceTrialPeriod(browserAPIs)) !== -1

    if (isTrialPeriod) {
        return true
    } else {
        return false
    }
}
