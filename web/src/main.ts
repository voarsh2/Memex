import { createBrowserHistory } from 'history'
import { CloudflareImageSupportBackend } from '@worldbrain/memex-common/ts/image-support/backend'
import { ImageSupportInterface } from '@worldbrain/memex-common/ts/image-support/types'
import { BackendType } from './types'
import { mainProgram } from './setup/main'
import { ProgramQueryParams } from './setup/types'

export async function setup(options: {
    backend: BackendType
    logLogicEvents?: boolean
    queryParams: ProgramQueryParams
}) {
    const imageSupportBackend = new CloudflareImageSupportBackend({
        env: process.env.NODE_ENV == 'production' ? 'production' : 'staging',
    })
    const imageSupport: ImageSupportInterface = {
        generateImageId: async () => '', // replaced later in services setup
        uploadImage: (params) => {
            let blob
            if (typeof params.image === 'string') {
                blob = dataURLToBlob(params.image)
            }

            return imageSupportBackend.uploadImage({
                ...params,
                image: blob ?? (params.image as Blob),
            })
        },
        getImageUrl: async (params) => imageSupportBackend.getImageUrl(params),
    }

    const setup = await mainProgram({ ...options, imageSupport })
    Object.assign(window, setup)

    // serviceWorker.unregister()
}

export async function main(options: {
    backend: BackendType
    logLogicEvents?: boolean
    queryParams: ProgramQueryParams
}) {
    await setup(options)
}

function dataURLToBlob(dataurl: string) {
    const parts = dataurl.split(';base64,')
    const byteString = atob(parts[1])
    const mime = parts[0].split(':')[1].split(';')[0]
    const buffer = new Uint8Array(byteString.length)

    for (let i = 0; i < byteString.length; i++) {
        buffer[i] = byteString.charCodeAt(i)
    }

    return new Blob([buffer], { type: mime })
}
