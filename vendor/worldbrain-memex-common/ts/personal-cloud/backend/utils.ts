import type StorageManager from '@worldbrain/storex/ts'
import type { PersonalDataChange } from '../../web-interface/types/storex-generated/personal-cloud'
import { DataChangeType } from '../storage/types'
import type { UploadToMediaParams } from './types'
import type { AutoPk } from '../../storage/types'

export async function writeMediaChange(
    params: Pick<
        UploadToMediaParams,
        'mediaPath' | 'changeInfo' | 'deviceId'
    > & {
        storageManager: StorageManager
        userId: number | string
        getNow?(): number
    },
) {
    const dataChange: PersonalDataChange = {
        type: DataChangeType.Modify,
        createdWhen: params.getNow?.() ?? ('$now' as any),
        collection: ':media',
        objectId: params.mediaPath,
        info: params.changeInfo,
    }
    await params.storageManager.collection('personalDataChange').createObject({
        ...dataChange,
        user: params.userId,
        createdByDevice: params.deviceId,
    })
}

export const buildMediaStoragePath = (args: {
    userId: AutoPk
    subDir: 'docContent' | 'favIcon'
    fileName: string
}): string => `/u/${args.userId}/${args.subDir}/${args.fileName}`
