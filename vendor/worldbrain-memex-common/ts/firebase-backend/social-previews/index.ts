import fetch from 'node-fetch'
import type * as adminModule from 'firebase-admin'
import { SocialPreviewHTMLRenderer } from './html-renderer'
import { createStorage } from '../setup'
import type {
    ExceptionCapturer,
    FunctionsConfigGetter,
    RequiredFunctionV2Modules,
} from '../types'
import type { HttpsOptions } from 'firebase-functions/v2/https'

export function socialPreviewFunctions(deps: {
    firebase: typeof adminModule
    functions: RequiredFunctionV2Modules
    getConfig: FunctionsConfigGetter
    captureException: ExceptionCapturer
}) {
    const isProd = process.env.GCLOUD_PROJECT === 'worldbrain-1057'

    const initSocialPreviewFunction = (opts: {
        extractIdsAndRenderPreview: (
            renderer: SocialPreviewHTMLRenderer,
            pathname: string,
        ) => Promise<string>
        fnRuntimeOpts: HttpsOptions
    }) =>
        deps.functions.https.onRequest(
            opts.fnRuntimeOpts,
            async (request, response) => {
                const { pathname } = new URL(
                    request.url,
                    `https://${request.headers.host}`,
                )

                const { modules: storage } = await createStorage({
                    firebase: deps.firebase,
                })
                const socialPreviewRenderer = new SocialPreviewHTMLRenderer({
                    fetch,
                    storage,
                    getFunctionConfig: deps.getConfig,
                    captureException: deps.captureException,
                })

                const previewHTML = await opts.extractIdsAndRenderPreview(
                    socialPreviewRenderer,
                    pathname,
                )
                response.setHeader('Content-Type', 'text/html')
                response.send(previewHTML)
            },
        )

    return {
        generateAnnotationSocialPreview: initSocialPreviewFunction({
            extractIdsAndRenderPreview: async (renderer, pathname) => {
                // Extract annotation ID from req URL of shape: https://memex.social/a/$ANNOT_ID
                const [, annotationId] = pathname.match(/^\/a\/(\w+)$/) ?? []
                if (annotationId == null) {
                    throw new Error(
                        'Could not extract annotation ID from request pathname',
                    )
                }
                return renderer.renderAnnotationPreview({ annotationId })
            },
            fnRuntimeOpts: {
                concurrency: 60,
                minInstances: isProd ? 1 : 0,
            },
        }),
        generatePageSocialPreview: initSocialPreviewFunction({
            extractIdsAndRenderPreview: async (renderer, pathname) => {
                // Extract list + list entry ID from req URL of shape: https://memex.social/c/$LIST_ID/p/$LIST_ENTRY_ID
                const [, listId, listEntryId] =
                    pathname.match(/^\/c\/(\w+)\/p\/(\w+)$/) ?? []
                if (listId == null || listEntryId == null) {
                    throw new Error(
                        'Could not extract list or list entry ID from request pathname',
                    )
                }
                return renderer.renderPagePreview({ listId, listEntryId })
            },
            fnRuntimeOpts: {
                concurrency: 60,
                minInstances: isProd ? 1 : 0,
            },
        }),
        generateListSocialPreview: initSocialPreviewFunction({
            extractIdsAndRenderPreview: async (renderer, pathname) => {
                // Extract list ID from req URL of shape: https://memex.social/c/$LIST_ID
                const [, listId] = pathname.match(/^\/c\/(\w+)$/) ?? []
                if (listId == null) {
                    throw new Error(
                        'Could not extract list ID from request pathname',
                    )
                }
                return renderer.renderListPreview({ listId })
            },
            fnRuntimeOpts: {
                concurrency: 60,
                minInstances: isProd ? 1 : 0,
            },
        }),
    }
}
