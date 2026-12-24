import {
    StorageModule,
    StorageModuleConfig,
    StorageModuleConstructorArgs,
} from '@worldbrain/storex-pattern-modules/ts'
import { params } from 'firebase-functions/v1'
import { STORAGE_VERSIONS } from '../../browser-extension/storage/versions'

export class ImageSupportClientStorage extends StorageModule {
    getConfig = (): StorageModuleConfig => ({
        collections: {
            images: {
                version: STORAGE_VERSIONS[31].version,
                fields: {
                    id: { type: 'string' },
                    createdWhen: { type: 'timestamp' },
                    normalizedPageUrl: { type: 'string' },
                    annotationUrl: { type: 'string' },
                },
                indices: [
                    { field: 'id', pk: true },
                    { field: 'createdWhen' },
                    { field: 'normalizedPageUrl' },
                ],
            },
        },
        operations: {
            createImage: {
                operation: 'createObject',
                collection: 'images',
            },
        },
    })

    async storeImage(image: {
        id: string
        createdWhen: number
        normalizedPageUrl: string
        annotationUrl: string
    }) {
        await this.operation('createImage', image)
    }
}
