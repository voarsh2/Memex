import { CLOUDFLARE_WORKER_URLS } from '../content-sharing/storage/constants'
import { IMAGE_UPLOAD_ROUTE, IMAGE_GET_ROUTE } from './constants'
import { ImageSupportBackend } from './types'
import { createImageUrlFromId } from './utils'

export class CloudflareImageSupportBackend implements ImageSupportBackend {
    workerUrl: string

    constructor(public options: { env: 'dev' | 'staging' | 'production' }) {
        this.workerUrl =
            options.env === 'production'
                ? CLOUDFLARE_WORKER_URLS.production
                : CLOUDFLARE_WORKER_URLS.staging
    }

    uploadImage: ImageSupportBackend['uploadImage'] = async (params) => {
        const ENDPOINT_URL = this.workerUrl + IMAGE_UPLOAD_ROUTE

        const headers = {
            'X-Image-ID': params.id,
        }
        if (params.image instanceof Blob) {
            headers['Content-Type'] = params.image.type
        }
        await globalThis.fetch(ENDPOINT_URL, {
            method: 'POST',
            headers: headers,
            body: params.image,
        })
    }

    getImageUrl: ImageSupportBackend['getImageUrl'] = (params) => {
        const imageUrl = createImageUrlFromId({
            id: params.id,
            env: this.options.env,
        })
        return imageUrl
    }
}

function dataURLToBlob(dataurl) {
    const parts = dataurl.split(',')
    const byteString = atob(parts[1])
    const mime = parts[0].split(':')[1].split(';')[0]
    const buffer = new Uint8Array(byteString.length)

    for (let i = 0; i < byteString.length; i++) {
        buffer[i] = byteString.charCodeAt(i)
    }

    return new Blob([buffer], { type: mime })
}
