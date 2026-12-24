import type StorageManager from '@worldbrain/storex/ts'
import type { AutoPk } from '../../storage/types'
import {
    createUploadStorageUtils,
    UploadStorageDependencies,
    UploadStorageUtils,
} from '../../personal-cloud/backend/translation-layer/storage-utils'
import { initSqlUsage } from '../../personal-cloud/backend/translation-layer/utils'
import type { SharedListDeleteAction } from '../../web-interface/types/storex-generated/content-sharing'

export async function createPersonalCloudStorageUtils(deps: {
    userId: AutoPk
    storageManager: StorageManager
    getSqlStorageMananager?: () => Promise<StorageManager>
    getNow?: () => number
}): Promise<UploadStorageUtils> {
    const storageUtilsDeps: UploadStorageDependencies = {
        deviceId: null,
        userId: deps.userId,
        storageManager: deps.storageManager,
        getSqlStorageMananager: deps.getSqlStorageMananager,
        getNow: deps.getNow ?? (() => Date.now()),
    }

    if (deps.getSqlStorageMananager) {
        await initSqlUsage(storageUtilsDeps)
    }
    return createUploadStorageUtils(storageUtilsDeps)
}

export const parseListMemberIds = ({
    listMemberIdsConcat,
}: SharedListDeleteAction): AutoPk[] => {
    const listMemberIds = listMemberIdsConcat.split(',')
    return listMemberIds
}

export const stringifyListMemberIds = (
    listMemberIds: AutoPk[],
): SharedListDeleteAction => {
    const listMemberIdsConcat = listMemberIds.join(',')
    return { listMemberIdsConcat }
}
