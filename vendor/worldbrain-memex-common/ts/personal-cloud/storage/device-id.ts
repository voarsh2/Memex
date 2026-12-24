import type { PersonalDeviceInfo } from '../../web-interface/types/storex-generated/personal-cloud'
import type PersonalCloudStorage from '.'
import type { PersonalCloudDeviceId } from '../backend/types'

export type DeviceIdCreator = (
    userId: string | number,
) => Promise<PersonalCloudDeviceId>

export const deviceIdCreatorFactory = (deps: {
    personalDeviceInfo: Omit<PersonalDeviceInfo, 'createdWhen' | 'updatedWhen'>
    serverStorage: { personalCloud: PersonalCloudStorage }
}): DeviceIdCreator => async (userId) => {
    const device = await deps.serverStorage.personalCloud.createDeviceInfo({
        userId,
        device: deps.personalDeviceInfo,
    })
    return device.id
}
