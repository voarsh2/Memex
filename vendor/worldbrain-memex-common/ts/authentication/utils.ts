import createResolvable from '@josephg/resolvable'
import type { DeviceIdCreator } from '../personal-cloud/storage/device-id'
import type { PersonalCloudDeviceId } from '../personal-cloud/backend/types'
import type { AuthService, AuthenticatedUser, AuthChange } from './types'

export async function* userChanges(
    authService: AuthService,
): AsyncIterableIterator<AuthenticatedUser | null> {
    let resolvable = createResolvable<AuthenticatedUser | null>()
    authService.events.on('changed', ({ user }) => {
        const oldResolvable = resolvable
        resolvable = createResolvable()
        oldResolvable.resolve(user)
    })

    while (true) {
        const user = await resolvable
        yield user
    }
}

export const authChangesGeneratorFactory = (deps: {
    authService: AuthService
    createDeviceId: DeviceIdCreator
    getDeviceId: () => Promise<PersonalCloudDeviceId | null>
    setDeviceId: (deviceId: PersonalCloudDeviceId) => Promise<void>
}): (() => AsyncIterableIterator<AuthChange>) =>
    async function* () {
        for await (const nextUser of userChanges(deps.authService)) {
            if (nextUser == null) {
                yield { nextUser, deviceId: null }
            } else {
                const existingDeviceID = await deps.getDeviceId()
                let deviceId: PersonalCloudDeviceId | null = existingDeviceID
                if (!existingDeviceID) {
                    const userId = nextUser.id
                    if (userId) {
                        const newDeviceId = await deps.createDeviceId(userId)
                        await deps.setDeviceId(newDeviceId)
                        deviceId = newDeviceId
                    }
                }
                yield { nextUser, deviceId }
            }
        }
    }
