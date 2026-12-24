import { EventEmitter } from 'events'
import type TypedEventEmitter from 'typed-emitter'
import type StorageManager from '@worldbrain/storex/ts'
import { ActionQueueStorage } from './storage'
import createResolvable, { Resolvable } from '@josephg/resolvable'
import type {
    ActionQueueInteraction,
    ActionQueueStorageVersions,
    ActionExecutor,
    ActionPreprocessor,
    ActionQueueEvents,
} from './types'
import { AsyncMutex } from '../utils/async-mutex'

export default class ActionQueue<Action extends { type: string }> {
    events = new EventEmitter() as TypedEventEmitter<ActionQueueEvents>

    storage: ActionQueueStorage<Action>
    forceQueueSkip = false
    pendingActionCount = 0

    _queingAction = new AsyncMutex()
    _executingPendingActions = new AsyncMutex()

    _paused?: Resolvable<void>
    _pendingActionsRetry?: Resolvable<void>
    _scheduledRetry: () => Promise<void>
    _scheduledRetryTimeout: number

    constructor(
        public options: {
            storageManager: StorageManager
            collectionName: string
            retryIntervalInMs: number
            versions: ActionQueueStorageVersions
            executeAction: ActionExecutor<Action>
            preprocessAction?: ActionPreprocessor<Action>
            setTimeout?: (job: () => void, timeout: number) => number
            onSetupError?: (err: Error) => void
        },
    ) {
        options.setTimeout = options.setTimeout ?? setTimeout
        this.storage = new ActionQueueStorage<Action>(options)
    }

    async setup(options?: { paused?: boolean }) {
        const handleError = (e: Error) => {
            // Log the error, but don't stop the entire extension setup
            console.error(e)
            this.options.onSetupError?.(e)
        }

        await this.resetPendingActionCount().catch(handleError)

        if (options?.paused) {
            this.pause()
        }

        this.executePendingActions().catch(handleError)
    }

    get isPaused(): boolean {
        return this._paused != null
    }

    async resetPendingActionCount() {
        // TODO: This seems to be the point of a lot of errors on ext upgrade. Find out why
        this.pendingActionCount = await this.storage.countPendingActions()
    }

    pause() {
        if (!this._paused) {
            this._paused = createResolvable()
        }
    }

    unpause() {
        const paused = this._paused
        if (paused) {
            delete this._paused
            paused.resolve()
        }
    }

    async waitForSync() {
        await this._executingPendingActions.wait()
    }

    async scheduleAction(
        action: Action,
        options: {
            queueInteraction: ActionQueueInteraction
        },
    ) {
        await this.scheduleManyActions([action], options)
    }

    async scheduleManyActions(
        actions: Action[],
        options: {
            queueInteraction: ActionQueueInteraction
            skipValidation?: boolean
        },
    ) {
        if (!options.skipValidation) {
            for (const [index, action] of actions.entries()) {
                const preprocessingResult = this.options.preprocessAction?.({
                    action,
                })
                if (preprocessingResult) {
                    if (preprocessingResult.valid === false) {
                        throw new Error(
                            `Tried to queue invalid action (${action.type}): ${preprocessingResult.validationError}`,
                        )
                    }
                    if (preprocessingResult.processed) {
                        actions[index] = preprocessingResult.processed
                    }
                }
            }
        }

        if (options.queueInteraction === 'skip-queue' || this.forceQueueSkip) {
            for (const action of actions) {
                await this.options.executeAction({ action })
            }
            return
        }

        const { releaseMutex } = await this._queingAction.lock()
        try {
            for (const action of actions) {
                await this.storage.queueAction({ action })
                this._modifyPendingActionCount(1)
            }
            releaseMutex()
        } finally {
            releaseMutex()
        }

        const executePendingActions = this.executePendingActions()
        if (options.queueInteraction === 'queue-and-await') {
            await executePendingActions
        }
        executePendingActions.catch((err) => {
            // we've already logged it inside executePendingActions()
        })
    }

    scheduleRetry = () => {
        this._pendingActionsRetry = createResolvable()
        this._scheduledRetry = async () => {
            delete this._scheduledRetry
            delete this._scheduledRetryTimeout
            await this.executePendingActions()
        }
        this._scheduledRetryTimeout = this.options.setTimeout!(
            this._scheduledRetry,
            this.options.retryIntervalInMs,
        )
    }

    async executePendingActions() {
        await this._paused

        const { releaseMutex } = await this._executingPendingActions.lock()
        try {
            if (this._pendingActionsRetry) {
                this._pendingActionsRetry.resolve()
                delete this._pendingActionsRetry
            }

            try {
                while (true) {
                    await this._queingAction.wait()
                    await this._paused

                    const action = await this.storage.peekAction()
                    if (!action) {
                        break
                    }

                    try {
                        const result = await this.options.executeAction({
                            action,
                        })
                        if (result && result.pauseAndRetry) {
                            this.pause()
                            this.scheduleRetry()
                            return
                        }
                    } catch (err) {
                        console.error(
                            `Error while executing action (retry scheduled):`,
                            action,
                            err,
                        )
                        throw err
                    }
                    this._modifyPendingActionCount(-1)
                    await this.storage.removeAction({ actionId: action.id })
                }
            } catch (e) {
                this.scheduleRetry()
                throw e
            }
        } finally {
            releaseMutex()
        }
    }

    async forcePendingActionsRetry() {
        await this._scheduledRetry()
    }

    _modifyPendingActionCount(delta: number) {
        this.pendingActionCount += delta
        this.events.emit('statsChanged', {
            pendingActionCount: this.pendingActionCount,
        })
    }
}
