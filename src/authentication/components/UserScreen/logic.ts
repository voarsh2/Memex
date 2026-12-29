import {
    UILogic,
    loadInitial,
    executeUITask,
    UIEventHandler,
} from '@worldbrain/memex-common/ts/main-ui/classes/logic'
import type { Dependencies, State, Event } from './types'
import { serverSync } from 'src/util/remote-functions-background'
import { checkStripePlan } from '@worldbrain/memex-common/ts/subscriptions/storage'
import {
    DEFAULT_POWERUP_LIMITS,
    MEMEX_IS_FREE,
} from '@worldbrain/memex-common/ts/subscriptions/constants'
import type { CustomerPowerUps } from '@worldbrain/memex-common/ts/subscriptions/availablePowerups'

type EventHandler<EventName extends keyof Event> = UIEventHandler<
    State,
    Event,
    EventName
>

const NO_POWERUPS: CustomerPowerUps = {
    AIpowerup: false,
    AIpowerupOwnKey: false,
    bookmarksPowerUp: false,
    lifetime: false,
    Unlimited: false,
}

export default class Logic extends UILogic<State, Event> {
    syncPromise: Promise<any>
    isExistingUser = false
    action?: 'login' | 'register'
    private copyResetTimer?: ReturnType<typeof setTimeout>

    constructor(private dependencies: Dependencies) {
        super()
    }

    getInitialState = (): State => ({
        step: 'tutorial',
        loadState: 'pristine',
        syncState: 'pristine',
        shouldShowLogin: true,
        newSignUp: false,
        mode: 'signup',
        email: '',
        password: '',
        displayName: '',
        saveState: 'pristine',
        passwordMatch: false,
        passwordConfirm: '',
        currentUser: null,
        passwordResetSent: false,
        AILimit: '',
        pageLimit: '',
        subscriptionStatus: null,
        subscriptionStatusLoading: 'running',
        loginToken: null,
        loadQRCode: 'pristine',
        systemSelectMenuState: false,
        generateTokenDisplay: null,
        copyToClipBoardState: 'pristine',
        server: null,
    })

    async init() {
        const { authBG } = this.dependencies
        await loadInitial(this, async () => {
            const user = await authBG.getCurrentUser()

            if (user != null) {
                this.isExistingUser = true
                await this._onUserLogIn(false)
                this.emitMutation({
                    loadState: { $set: 'success' },
                    currentUser: { $set: user },
                })
            } else {
                // ServerSync, which shows the fields, says why if this fails
                const status = await serverSync
                    .getServerSyncStatus()
                    .catch((err) => console.error(err))
                const server = status ? status.server : null
                this.emitMutation({
                    server: { $set: server ?? null },
                    mode: { $set: 'signup' },
                })
                // With a web app, sign up and login happen there
                if (server?.webUrl) {
                    await chrome.tabs.create({ url: `${server.webUrl}/auth` })
                }
            }
        })
    }

    private async _onUserLogIn(newSignUp: boolean) {
        this.emitMutation({
            shouldShowLogin: { $set: false },
            newSignUp: { $set: newSignUp },
        })

        if (!this.isExistingUser) {
            this.syncPromise = executeUITask(this, 'syncState', async () =>
                this.dependencies.personalCloudBG.enableCloudSyncForNewInstall(),
            )
        }
    }

    getCurrentUser: EventHandler<'getCurrentUser'> = ({ event }) => {
        this.emitMutation({
            currentUser: { $set: event.currentUser },
            loadState: { $set: 'success' },
        })
    }
    toggleGenerateTokenSystemSelectMenu: EventHandler<'toggleGenerateTokenSystemSelectMenu'> =
        ({ event, previousState }) => {
            this.emitMutation({
                systemSelectMenuState: {
                    $set: !previousState.systemSelectMenuState,
                },
            })
        }
    copyCodeToClipboard: EventHandler<'copyCodeToClipboard'> = async ({
        previousState,
    }) => {
        try {
            await navigator.clipboard.writeText(previousState.loginToken)
            this.emitMutation({
                copyToClipBoardState: {
                    $set: 'success',
                },
            })
            clearTimeout(this.copyResetTimer)
            this.copyResetTimer = setTimeout(() => {
                this.emitMutation({
                    copyToClipBoardState: {
                        $set: 'pristine',
                    },
                })
            }, 3000)
        } catch (error) {
            console.error('Could not copy the login code', error)
            this.emitMutation({
                copyToClipBoardState: {
                    $set: 'error',
                },
            })
        }
    }

    generateLoginToken: EventHandler<'generateLoginToken'> = async ({
        event,
    }) => {
        if (event.system === 'iOs') {
            this.emitMutation({
                generateTokenDisplay: { $set: 'text' },
            })
        }
        if (event.system === 'android') {
            this.emitMutation({
                generateTokenDisplay: { $set: 'qr' },
            })
        }
        await executeUITask(this, 'loadQRCode', async () => {
            const token = await this.dependencies.authBG.generateLoginToken()
            this.emitMutation({ loginToken: { $set: token } })
        })
    }

    onUserLogIn: EventHandler<'onUserLogIn'> = async ({ event }) => {
        await this._onUserLogIn(!!event.newSignUp)
    }

    setAuthDialogMode: EventHandler<'setAuthDialogMode'> = ({ event }) => {
        return { authDialogMode: { $set: event.mode } }
    }

    sendPasswordReset: EventHandler<'sendPasswordReset'> = ({
        previousState,
        event,
    }) => {
        this.emitMutation({ passwordResetSent: { $set: true } })
        this.dependencies.authBG.sendPasswordResetEmailProcess(
            previousState.currentUser.email,
        )
    }

    signedOut: EventHandler<'signedOut'> = ({ event }) => ({
        currentUser: { $set: null },
        server: { $set: event.server ?? null },
    })

    cleanup: EventHandler<'cleanup'> = () => {
        clearTimeout(this.copyResetTimer)
    }

    setSubscriptionStatus: EventHandler<'setSubscriptionStatus'> = async ({
        event,
    }) => {
        await executeUITask(this, 'subscriptionStatusLoading', async () => {
            const subscriptionStatusInfo: CustomerPowerUps =
                (event.email &&
                    (await checkStripePlan(
                        event.email,
                        this.dependencies.browserAPIs,
                    ))) ??
                NO_POWERUPS

            const hasBookmarkPowerUp =
                subscriptionStatusInfo.bookmarksPowerUp ||
                subscriptionStatusInfo.lifetime
            const hasAIPowerUp =
                subscriptionStatusInfo.AIpowerup ||
                subscriptionStatusInfo.AIpowerupOwnKey ||
                subscriptionStatusInfo.lifetime
            const hasAnyPowerUp = Object.values(subscriptionStatusInfo).some(
                Boolean,
            )

            this.emitMutation({
                pageLimit: {
                    $set: hasBookmarkPowerUp
                        ? 'Unlimited'
                        : String(DEFAULT_POWERUP_LIMITS.bookmarksPowerUp),
                },
                AILimit: {
                    $set: hasAIPowerUp
                        ? 'Unlimited'
                        : String(DEFAULT_POWERUP_LIMITS.AIpowerup),
                },
                subscriptionStatus: {
                    $set: MEMEX_IS_FREE
                        ? 'free'
                        : hasAnyPowerUp
                          ? 'active'
                          : 'no-subscription',
                },
            })
        })
    }
}
