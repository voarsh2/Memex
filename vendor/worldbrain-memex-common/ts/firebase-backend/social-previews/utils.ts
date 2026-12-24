import { CLOUDFLARE_WORKER_URLS } from '../../content-sharing/storage/constants'
import type {
    SharedAnnotation,
    SharedList,
    SharedPageInfo,
} from '../../content-sharing/types'
import { extractUrlParts } from '../../url-utils/extract-parts'

const getBaseUrl = (opts: { isProduction?: boolean }) =>
    opts.isProduction
        ? CLOUDFLARE_WORKER_URLS.production
        : CLOUDFLARE_WORKER_URLS.staging

export function generateAnnotationPreviewUrl(opts: {
    pageInfo: Pick<SharedPageInfo, 'originalUrl'>
    annotation: Pick<SharedAnnotation, 'comment' | 'body'>
    isProduction?: boolean
}): string {
    const baseUrl = getBaseUrl(opts)
    const { domain } = extractUrlParts(opts.pageInfo.originalUrl)

    return `${baseUrl}/annotation-preview.png?highlight=${encodeURIComponent(
        opts.annotation.body ?? opts.annotation.comment,
    )}&domain=${domain}`
}

export function generateListPreviewUrl(opts: {
    list: Pick<SharedList, 'title'>
    isProduction?: boolean
}): string {
    const baseUrl = getBaseUrl(opts)

    return `${baseUrl}/list-preview.png?name=${encodeURIComponent(
        opts.list.title,
    )}`
}

export function generatePagePreviewUrl(opts: {
    data: {
        title?: string
        image?: string
    }
    isProduction?: boolean
}): string {
    const baseUrl = getBaseUrl(opts)
    const url = new URL(`${baseUrl}/page-preview.png`)
    if (opts.data.image) {
        url.searchParams.set('image_src', opts.data.image)
    }
    if (opts.data.title) {
        url.searchParams.set('title', opts.data.title)
    }
    return url.href
}
