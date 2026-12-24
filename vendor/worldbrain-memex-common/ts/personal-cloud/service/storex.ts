import type fetch from 'node-fetch'
import type StorageManager from '@worldbrain/storex/ts'
import type { PersonalCloudService } from '../backend/types'
import {
    uploadClientUpdates,
    downloadClientUpdates,
    countPendingClientUpdates,
} from '../backend/translation-layer'
import type {
    FunctionsBackendStorage,
    FunctionsBackendServices,
    FunctionsConfigGetter,
    ExceptionCapturer,
} from '../../firebase-backend/types'

export default class StorexPersonalCloudService implements PersonalCloudService {
    constructor(
        public options: {
            fetch: typeof fetch
            getConfig: FunctionsConfigGetter
            captureException: ExceptionCapturer
            storageManager: StorageManager
            storageModules: Pick<
                FunctionsBackendStorage['modules'],
                'contentSharing' | 'users'
            >
            getSqlStorageMananager?(): Promise<StorageManager>
            services: Pick<
                FunctionsBackendServices,
                'activityStreams' | 'pushMessaging'
            >
            getNow(): number
            getCurrentUserId(): Promise<number | string | null>
        },
    ) {}

    uploadClientUpdates: PersonalCloudService['uploadClientUpdates'] = async (
        params,
    ) => {
        const userId = await this.options.getCurrentUserId()
        if (!userId) {
            throw new Error(
                `Tried to upload client updates without being logged in`,
            )
        }

        return uploadClientUpdates({
            ...this.options,
            ...params,
            userId,
        })
    }

    downloadClientUpdates: PersonalCloudService['downloadClientUpdates'] =
        async (params) => {
            const userId = await this.options.getCurrentUserId()
            if (!userId) {
                throw new Error(
                    `Tried to download client updates without being logged in`,
                )
            }

            return downloadClientUpdates({
                ...this.options,
                ...params,
                userId,
            })
        }

    countPendingClientUpdates: PersonalCloudService['countPendingClientUpdates'] =
        async (params) => {
            const userId = await this.options.getCurrentUserId()
            if (!userId) {
                throw new Error(
                    `Tried to upload client updates without being logged in`,
                )
            }

            return countPendingClientUpdates({
                ...this.options,
                ...params,
                userId,
            })
        }
}
