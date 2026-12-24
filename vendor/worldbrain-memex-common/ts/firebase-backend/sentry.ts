import * as Sentry from '@sentry/node'
import { defineString, defineSecret } from 'firebase-functions/params'
import { runningAsFunction, runningInEmulator } from './constants'
import { setupFunctionsConfig } from './config-params'
import type { ExceptionCapturer } from './types'

let initialized = false

/**
 * NOTE: This only support v2 Firebase functions
 */
export const captureException: ExceptionCapturer = async (err, context) => {
    const report = (reason: string) => {
        console.error(`Captured exception (${reason}):`, err)
        if (context) {
            console.error('Capture exception context', context)
        }
    }

    const { deployment, sentry } = setupFunctionsConfig({
        defineSecret,
        defineString,
    })()

    if (
        !runningAsFunction ||
        runningInEmulator ||
        deployment?.environment === 'staging'
    ) {
        report('not in real Firebase, so not sending to Sentry')
        return
    }

    if (sentry?.dsn) {
        Sentry.init({ dsn: sentry.dsn, environment: deployment?.environment })
        initialized = true
    }
    if (initialized) {
        Sentry.captureException(
            err,
            context && {
                user: { id: context.user.id.toString() },
                extra: context.extra,
            },
        )
        await Sentry.flush(500)
    } else {
        report('could not init Sentry')
    }
}
