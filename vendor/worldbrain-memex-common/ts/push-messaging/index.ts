import type { messaging } from 'firebase-admin'
import type { FunctionsBackendStorageModules } from '../firebase-backend/types'
import type { PushMessagingServiceInterface } from './types'

// Error codes: https://firebase.google.com/docs/cloud-messaging/send-message#admin
const messagingTokenErrors = new Set([
    'messaging/invalid-argument',
    'messaging/invalid-recipient',
    'messaging/invalid-registration-token',
    'messaging/registration-token-not-registered',
])

interface Dependencies {
    fbMessaging: Pick<messaging.Messaging, 'sendEach'>
    storageModules: Pick<FunctionsBackendStorageModules, 'users'>
}

export class PushMessagingService implements PushMessagingServiceInterface {
    constructor(private deps: Dependencies) {}

    sendToUser: PushMessagingServiceInterface['sendToUser'] = async (
        userReference,
        payload,
    ) => {
        const { fbMessaging, storageModules } = this.deps
        const fcmRegistrations = await storageModules.users.getUserFCMRegistrationTokens(
            userReference,
        )

        if (!fcmRegistrations.length) {
            return
        }

        const messages: messaging.Message[] = fcmRegistrations.map((reg) => ({
            token: reg.token,
            data: payload,
        }))

        const oldTokens: string[] = []

        // There's a hard upper-bound of 500 messages per batch
        const SEND_BATCH_SIZE = 500
        for (let i = 0; i < messages.length; i += SEND_BATCH_SIZE) {
            const batch = messages.slice(i, i + SEND_BATCH_SIZE)
            const result = await fbMessaging.sendEach(batch)

            result.responses.forEach((res, batchIndex) => {
                if (messagingTokenErrors.has(res.error?.code)) {
                    oldTokens.push(fcmRegistrations[i + batchIndex].token)
                }
            })
        }

        if (oldTokens.length) {
            await storageModules.users.deleteUserFCMRegistrationsByTokens(
                userReference,
                oldTokens,
            )
        }
    }
}
