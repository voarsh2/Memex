import { CLOUDFLARE_WORKER_URLS } from '../content-sharing/storage/constants'
import { IMAGE_GET_ROUTE } from './constants'

export function createImageUrlFromId(params: {
    id: string
    env: 'development' | 'staging' | 'production' | string
}): string {
    const workerUrl =
        params.env === 'production'
            ? CLOUDFLARE_WORKER_URLS.production
            : CLOUDFLARE_WORKER_URLS.staging

    const imageUrl = workerUrl + IMAGE_GET_ROUTE + '?id=' + params.id

    return imageUrl
}
