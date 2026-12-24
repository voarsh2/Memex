const currentDate = new Date(Date.now())

export const TABS_RUNNING_AI_STORAGE_KEY = '@tabAI'
export const COUNTER_STORAGE_KEY = '@status'
export const SIGNUP_TIMESTAMP_STORAGE_KEY = 'localSettings.signupTimestamp'
export const OPEN_AI_API_KEY = '@openAIKey'
export const DEFAULT_COUNTER_STORAGE_VALUE = {
    pU: {
        AIpowerup: false,
        Unlimited: false,
        AIpowerupOwnKey: false,
        bookmarksPowerUp: false,
        lifetime: false,
    },
}
export const PRO_PLAN_LIMIT = 300
export const AI_SUMMARY_URLS = '@aiSummaryURLs'

export const DEFAULT_POWERUP_LIMITS = {
    bookmarksPowerUp: 3,
    AIpowerup: 3,
}
export const DEFAULT_QUOTA_PERIODS = {
    bookmarksPowerUp: 25,
    AIpowerup: 25,
}
export const DEFAULT_TRIAL_PERIOD = 15

export const DEFAULT_TESTING_EMAIL = 'info@worldbrain.io'
