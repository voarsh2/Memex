import type { FunctionsConfigGetter, RequiredFunctionV2Modules } from '../types'
import type firebaseModule from 'firebase-admin'
import type { CreateNewLinkFromMentionParams } from '../../bsky/service/types'
import { getPageLinkPath, getWebUIBaseUrl } from '../../content-sharing/utils'
import { BskyAgent } from '@atproto/api'
import { createFunctionsServices, createStorage } from '../setup'

const BLUESKY_USERNAME = 'memexgarden.bsky.social'
const BLUESKY_PASSWORD = '4shzb04m1#pim6b6'

export function initBlueskyBotMentionHandlerFunction(options: {
    firebase: typeof firebaseModule
    functions: RequiredFunctionV2Modules
    getConfig: FunctionsConfigGetter
}) {
    const isProd = process.env.GCLOUD_PROJECT === 'worldbrain-1057'

    return options.functions.https.onRequest(
        { cors: true, minInstances: isProd ? 1 : 0 },
        async (req, resp) => {
            const request = req.body as CreateNewLinkFromMentionParams
            const storage = await createStorage(options)
            const services = createFunctionsServices({
                storage,
                getCurrentUserId: () => null,
                firebase: options.firebase,
                getConfig: options.getConfig,
            })

            const uris = [request.postId]
            if (request.parentId) {
                uris.push(request.parentId)
            }
            const apiUrl = `https://public.api.bsky.app/xrpc/app.bsky.feed.getPosts?${uris
                .map((uri) => `uris=${uri}`)
                .join('&')}`

            try {
                const response = await fetch(apiUrl)
                const data = await response.json()

                const originalPost = data.posts.find(
                    (post) => post.uri === request.postId,
                )

                if (originalPost?.author?.handle === BLUESKY_USERNAME) {
                    resp.status(400).send({
                        success: false,
                        error: 'Cannot reply to own post',
                    })
                    return
                }

                let postToReplyTo = null
                let urlToProcess = findLinkFeature(originalPost)

                if (urlToProcess) {
                    postToReplyTo = originalPost
                } else if (request.parentId) {
                    postToReplyTo = data.posts.find(
                        (post) => post.uri === request.parentId,
                    )
                    urlToProcess = findLinkFeature(postToReplyTo)
                }

                if (!urlToProcess) {
                    resp.status(400).send({
                        success: false,
                        error: 'No link feature found',
                    })
                    return
                }

                let createPageLinkResults = null

                try {
                    if (!urlToProcess) {
                        throw new Error('No URL to process found')
                    }

                    createPageLinkResults = await services.contentSharing.createPageLink(
                        {
                            fullPageUrl: urlToProcess,
                            pageLinkType: 'bsky',
                            bskyPostRef: request.parentId,
                            bskyBotMentionPostRef: request.postId,
                        },
                    )

                    if (!createPageLinkResults) {
                        throw new Error('Failed to create page link')
                    }
                } catch (error) {
                    console.error('Error creating page link:', error)
                    resp.status(500).send({
                        success: false,
                        error: error.message || 'Error creating page link',
                    })
                    return
                }

                const {
                    remoteListId,
                    remoteListEntryId,
                } = createPageLinkResults

                const url = `${getWebUIBaseUrl(
                    options.getConfig().deployment.environment ?? 'staging',
                )}${getPageLinkPath({
                    remoteListId,
                    remoteListEntryId,
                })}`

                const agent = new BskyAgent({
                    service: 'https://bsky.social',
                })

                await agent.login({
                    identifier: BLUESKY_USERNAME,
                    password: BLUESKY_PASSWORD,
                })

                const author = originalPost?.author?.handle
                const authorDid = originalPost?.author?.did

                const authoreReferenceText = `@${author}`
                const authoreReferenceTextLength = authoreReferenceText.length
                const textBeforeUrl = ` started annotating the link in this post.\n\n`
                const textBeforeUrlLength = textBeforeUrl.length
                const urlWord = '>> Join the conversation here.'
                const byteStartURL =
                    authoreReferenceTextLength + textBeforeUrlLength
                const byteEndURL = byteStartURL + urlWord.length

                const textBeforeMemexTag = `\n\n PS: Reply `
                const textBeforeMemexTagLength = textBeforeMemexTag.length
                const memexTag = '#memex'
                const memexTagLength = memexTag.length
                const textAfterMemexTag = ` under any post you want to annotate.`
                const byteStartMemexTag = byteEndURL + textBeforeMemexTagLength
                const byteEndMemexTag = byteStartMemexTag + memexTagLength

                const text = `${authoreReferenceText}${textBeforeUrl}${urlWord}${textBeforeMemexTag}${memexTag}${textAfterMemexTag}`

                await agent.post({
                    reply: {
                        root: {
                            uri: postToReplyTo.uri,
                            cid: postToReplyTo.cid,
                        },
                        parent: {
                            uri: postToReplyTo.uri,
                            cid: postToReplyTo.cid,
                        },
                    },
                    text: text,
                    facets: [
                        {
                            index: {
                                byteStart: byteStartURL,
                                byteEnd: byteEndURL,
                            },
                            features: [
                                {
                                    $type: 'app.bsky.richtext.facet#link',
                                    uri: url,
                                },
                            ],
                        },
                        {
                            index: {
                                byteStart: 0,
                                byteEnd: authoreReferenceTextLength,
                            },
                            features: [
                                {
                                    $type: 'app.bsky.richtext.facet#mention',
                                    did: authorDid,
                                },
                            ],
                        },
                        {
                            index: {
                                byteStart: byteStartMemexTag,
                                byteEnd: byteEndMemexTag,
                            },
                            features: [
                                {
                                    $type: 'app.bsky.richtext.facet#tag',
                                    tag: 'memex',
                                },
                            ],
                        },
                    ],
                })

                resp.header('Access-Control-Allow-Origin', '*')
                resp.header('Access-Control-Allow-Methods', '*')
                resp.header('Access-Control-Allow-Headers', '*')
                resp.send({ success: true })
            } catch (error) {
                console.error('Error fetching posts:', error)
            }
        },
    )
}

const findLinkFeature = (post: any): string | null => {
    if (!post?.record?.facets) {
        return null
    }

    const linkFeature = post.record.facets
        .find((facet) =>
            facet.features?.some(
                (feature) => feature.$type === 'app.bsky.richtext.facet#link',
            ),
        )
        ?.features?.find((f) => f.$type === 'app.bsky.richtext.facet#link')

    return linkFeature?.uri ?? null
}

export type handleMentionResponse = {
    success: boolean
    error?: string
}
