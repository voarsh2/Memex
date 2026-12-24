import type StorageManager from '@worldbrain/storex/ts'
import type firebaseModule from 'firebase-admin'
import type { PersonalCloudMediaBackend } from './types'
import { writeMediaChange } from './utils'

export class FirebaseAdminPersonalCloudMediaBackend implements PersonalCloudMediaBackend {
    constructor(
        public options: {
            firebase: typeof firebaseModule
            storageManager: StorageManager
        },
    ) {}

    uploadToMedia: PersonalCloudMediaBackend['uploadToMedia'] = async (
        params,
    ) => {
        const { firebase, storageManager } = this.options
        if (!params.userId) {
            throw new Error(
                `Tried to upload to storage without providing a user ID`,
            )
        }

        let { mediaPath } = params
        if (mediaPath.startsWith('/')) {
            mediaPath = mediaPath.slice(1)
        }
        const storage = firebase.storage()
        const file = storage.bucket().file(mediaPath)

        if (
            typeof params.mediaObject === 'string' ||
            params.mediaObject instanceof Buffer
        ) {
            await file.save(params.mediaObject, {
                contentType: params.contentType ?? 'text/plain',
            })
        } else {
            throw new Error(
                `Unknown type provided for mediaObject - cannot upload`,
            )
        }
        await writeMediaChange({
            ...params,
            storageManager,
            userId: params.userId!,
        })
    }

    downloadFromMedia: PersonalCloudMediaBackend['downloadFromMedia'] = async (
        params,
    ) => {
        throw new Error(
            `Download on firebase-admin PersonalCloudMediaBackend is not yet implemented`,
        )
    }
}
