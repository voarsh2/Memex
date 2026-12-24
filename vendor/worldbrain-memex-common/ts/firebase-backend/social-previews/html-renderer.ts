import type fetch from 'node-fetch'
import * as cheerio from 'cheerio'
import type { AutoPk } from '../../storage/types'
import type {
    ExceptionCapturer,
    FunctionsBackendStorageModules,
    FunctionsConfigGetter,
} from '../types'
import { renderTemplate } from './html-template'
import {
    generateAnnotationPreviewUrl,
    generateListPreviewUrl,
    generatePagePreviewUrl,
} from './utils'

export interface SocialPreviewHTMLRendererInterface {
    renderListPreview(opts: { listId: AutoPk }): Promise<string>
    renderPagePreview(opts: {
        listId: AutoPk
        listEntryId: AutoPk
    }): Promise<string>
    renderAnnotationPreview(opts: { annotationId: AutoPk }): Promise<string>
}

interface SocialPreviewData {
    image?: string
    title?: string
    description?: string
}

export class SocialPreviewHTMLRenderer
    implements SocialPreviewHTMLRendererInterface {
    constructor(
        private opts: {
            fetch: typeof fetch
            storage: Pick<FunctionsBackendStorageModules, 'contentSharing'>
            getFunctionConfig: FunctionsConfigGetter
            captureException: ExceptionCapturer
        },
    ) {}

    private async fetchPreviewDataForPage(
        url: string,
    ): Promise<SocialPreviewData> {
        const pageResponse = await this.opts.fetch(url)
        if (!pageResponse.ok) {
            throw new Error(
                `Failed to fetch original page at "${url}". Request errored with status ${pageResponse.status} - ${pageResponse.statusText}`,
            )
        }

        const pageHtml = await pageResponse.text()
        const $ = cheerio.load(pageHtml)
        const ogTagSelector = (tag: string) =>
            `head > meta[property='og:${tag}']`
        const title = $(ogTagSelector('title')).attr('content')
        const image = $(ogTagSelector('image')).attr('content')
        const description = $(ogTagSelector('description')).attr('content')

        return { title, image, description }
    }

    private getBundleSrcs = (): string[] => {
        const config = this.opts.getFunctionConfig()
        return config.social_previews?.web_ui_bundles?.split(' ') ?? []
    }

    renderListPreview: SocialPreviewHTMLRendererInterface['renderListPreview'] = async ({
        listId,
    }) => {
        const bundleSrcs = this.getBundleSrcs()
        const listData = await this.opts.storage.contentSharing.getListByReference(
            {
                type: 'shared-list-reference',
                id: listId,
            },
        )
        // If data could not be found, return base HTML to let JS still load 404 route if user opens page
        if (!listData) {
            return renderTemplate({ bundleSrcs })
        }

        let ogImgSrc: string
        const _renderTemplate = () =>
            renderTemplate({
                ogImgSrc,
                bundleSrcs,
                listData: {
                    id: listId,
                    creator: listData.creator.id,
                    title: listData.title,
                    description: listData.description,
                    type: listData.type,
                    platform: listData.platform,
                    createdWhen: listData.createdWhen,
                    updatedWhen: listData.updatedWhen,
                },
            })

        try {
            ogImgSrc = generateListPreviewUrl({
                list: listData,
                isProduction:
                    this.opts.getFunctionConfig()?.deployment?.environment ===
                    'production',
            })
        } catch (err) {
            await this.opts.captureException(err)
        } finally {
            return _renderTemplate()
        }
    }

    renderPagePreview: SocialPreviewHTMLRendererInterface['renderPagePreview'] = async ({
        listId,
        listEntryId,
    }) => {
        const bundleSrcs = this.getBundleSrcs()
        const listData = await this.opts.storage.contentSharing.getListByReference(
            {
                type: 'shared-list-reference',
                id: listId,
            },
        )
        // If data could not be found, return base HTML to let JS still load 404 route if user opens page
        if (!listData) {
            return renderTemplate({ bundleSrcs })
        }

        const listEntryData = await this.opts.storage.contentSharing.getListEntryByReference(
            {
                type: 'shared-list-entry-reference',
                id: listEntryId,
            },
        )
        if (!listEntryData) {
            return renderTemplate({ bundleSrcs })
        }

        let previewData: SocialPreviewData = {}
        try {
            previewData = await this.fetchPreviewDataForPage(
                listEntryData.originalUrl,
            )
        } catch (err) {
            console.error(err)
        }

        let ogImgSrc: string
        const _renderTemplate = () =>
            renderTemplate({
                ogImgSrc,
                bundleSrcs,
                listData: {
                    id: listId,
                    creator: listData.creator.id,
                    title: listData.title,
                    description: listData.description,
                    type: listData.type,
                    platform: listData.platform,
                    createdWhen: listData.createdWhen,
                    updatedWhen: listData.updatedWhen,
                },
                listEntryData: {
                    id: listEntryId,
                    creator: listEntryData.creator.id,
                    normalizedUrl: listEntryData.normalizedUrl,
                    originalUrl: listEntryData.originalUrl,
                    entryTitle: previewData.title ?? listEntryData.entryTitle,
                    createdWhen: listEntryData.createdWhen,
                    updatedWhen: listEntryData.updatedWhen,
                    description: previewData.description,
                },
            })

        try {
            ogImgSrc = generatePagePreviewUrl({
                data: {
                    title: previewData.title ?? listEntryData.entryTitle,
                    image: previewData.image,
                },
                isProduction:
                    this.opts.getFunctionConfig()?.deployment?.environment ===
                    'production',
            })
        } catch (err) {
            await this.opts.captureException(err)
        } finally {
            return _renderTemplate()
        }
    }

    renderAnnotationPreview: SocialPreviewHTMLRendererInterface['renderAnnotationPreview'] = async ({
        annotationId,
    }) => {
        const bundleSrcs = this.getBundleSrcs()
        const annotationData = await this.opts.storage.contentSharing.getAnnotation(
            {
                reference: {
                    type: 'shared-annotation-reference',
                    id: annotationId,
                },
            },
        )
        // If data could not be found, return base HTML to let JS still load 404 route if user opens page
        if (!annotationData) {
            return renderTemplate({ bundleSrcs })
        }

        const pageData = await this.opts.storage.contentSharing.getPageInfoByCreatorAndUrl(
            {
                creatorReference: annotationData.creatorReference,
                normalizedUrl: annotationData.annotation.normalizedPageUrl,
            },
        )
        if (!pageData) {
            return renderTemplate({ bundleSrcs })
        }

        let ogImgSrc: string
        const _renderTemplate = () =>
            renderTemplate({
                ogImgSrc,
                bundleSrcs,
                annotationData: {
                    id: annotationId,
                    creator: annotationData.creatorReference.id,
                    ...annotationData.annotation,
                },
                pageData: {
                    id: pageData.reference.id,
                    creator: annotationData.creatorReference.id,
                    ...pageData.pageInfo,
                },
            })

        try {
            ogImgSrc = generateAnnotationPreviewUrl({
                pageInfo: pageData.pageInfo,
                annotation: annotationData.annotation,
                isProduction:
                    this.opts.getFunctionConfig()?.deployment?.environment ===
                    'production',
            })
        } catch (err) {
            await this.opts.captureException(err)
        } finally {
            return _renderTemplate()
        }
    }
}
