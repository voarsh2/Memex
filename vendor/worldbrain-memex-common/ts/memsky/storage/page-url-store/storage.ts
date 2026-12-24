import {
    StorageModule,
    StorageModuleConfig,
} from '@worldbrain/storex-pattern-modules/ts'
import { STORAGE_VERSIONS } from '../constants'
import type {
    BlueskyPostDoc,
    BlueskyPostLinkDoc,
    NormalizedPageUrlDoc,
    PageUrlStoreStorageModuleInterface,
} from './types'
import { normalizeUrl } from '../../utils/normalize-url'

export class PageUrlStoreStorageModule
    extends StorageModule
    implements PageUrlStoreStorageModuleInterface
{
    getConfig(): StorageModuleConfig {
        return {
            collections: {
                normalizedPageUrls: {
                    version: STORAGE_VERSIONS[0],
                    fields: {
                        normalizedPageUrl: { type: 'string' },
                        updatedWhen: { type: 'timestamp' },
                    },
                    indices: [
                        {
                            field: 'normalizedPageUrl',
                            pk: true,
                        },
                        { field: 'updatedWhen' },
                    ],
                },
                blueskyPosts: {
                    version: STORAGE_VERSIONS[0],
                    fields: {
                        blueskyPostRecordKey: { type: 'string' },
                        blueskyPostAuthorDid: { type: 'string' },
                        blueskyParentPostRecordKey: {
                            type: 'string',
                            optional: true,
                        },
                        blueskyParentPostAuthorDid: {
                            type: 'string',
                            optional: true,
                        },
                        languages: { type: 'json' },
                        createdWhen: { type: 'timestamp' },
                    },
                    indices: [
                        {
                            field: [
                                'blueskyPostRecordKey',
                                'blueskyPostAuthorDid',
                            ],
                            unique: true,
                        },
                        { field: 'blueskyPostAuthorDid' },
                        { field: 'blueskyParentPostRecordKey' },
                        { field: 'languages' },
                        { field: 'createdWhen' },
                    ],
                },
                blueskyPostLinks: {
                    version: STORAGE_VERSIONS[0],
                    fields: {
                        blueskyPostId: { type: 'string' },
                        normalizedPageUrl: { type: 'string' },
                    },
                    indices: [
                        {
                            field: ['blueskyPostId', 'normalizedPageUrl'],
                            unique: true,
                        },
                        { field: 'normalizedPageUrl' },
                    ],
                },
            },
            accessRules: {
                permissions: {
                    blueskyPosts: {
                        read: { rule: true },
                    },
                    blueskyPostLinks: {
                        read: { rule: true },
                    },
                },
            },
            operations: {
                createBlueskyPost: {
                    operation: 'createObject',
                    collection: 'blueskyPosts',
                },
                createBlueskyPostLink: {
                    operation: 'createObject',
                    collection: 'blueskyPostLinks',
                },
                createNormalizedPageUrl: {
                    operation: 'createObject',
                    collection: 'normalizedPageUrls',
                },
                findBlueskyPostLinksByNormalizedPageUrl: {
                    operation: 'findObjects',
                    collection: 'blueskyPostLinks',
                    args: {
                        normalizedPageUrl: '$normalizedPageUrl:string',
                    },
                },
                findBlueskyPostLinksByPostId: {
                    operation: 'findObjects',
                    collection: 'blueskyPostLinks',
                    args: {
                        blueskyPostId: '$blueskyPostId:string',
                    },
                },
                findBlueskyPostByAuthorDidAndRecordKey: {
                    operation: 'findObject',
                    collection: 'blueskyPosts',
                    args: {
                        blueskyPostAuthorDid: '$blueskyPostAuthorDid:string',
                        blueskyPostRecordKey: '$blueskyPostRecordKey:string',
                    },
                },
                findBlueskyPostsByIds: {
                    operation: 'findObjects',
                    collection: 'blueskyPosts',
                    args: {
                        id: { $in: '$ids:string[]' },
                    },
                },
                deleteBlueskyPost: {
                    operation: 'deleteObject',
                    collection: 'blueskyPosts',
                    args: {
                        id: '$id:string',
                    },
                },
                deleteBlueskyPostLinks: {
                    operation: 'deleteObjects',
                    collection: 'blueskyPostLinks',
                    args: {
                        id: { $in: '$ids:string[]' },
                    },
                },
            },
        }
    }

    private async createBlueskyPost(
        post: BlueskyPostDoc,
    ): Promise<{ id: string }> {
        let { object } = await this.operation('createBlueskyPost', {
            blueskyPostRecordKey: post.blueskyPostRecordKey,
            blueskyPostAuthorDid: post.blueskyPostAuthorDid,
            blueskyParentPostRecordKey: post.blueskyParentPostRecordKey ?? null,
            blueskyParentPostAuthorDid: post.blueskyParentPostAuthorDid ?? null,
            createdWhen: post.createdWhen,
            languages: post.languages,
        })
        return { id: object.id }
    }

    private async createBlueskyPostLink(
        link: BlueskyPostLinkDoc,
    ): Promise<void> {
        await this.operation('createBlueskyPostLink', {
            blueskyPostId: link.blueskyPostId,
            normalizedPageUrl: link.normalizedPageUrl,
        })
    }

    private async createNormalizedPageUrl(
        url: NormalizedPageUrlDoc,
    ): Promise<void> {
        await this.operation('createNormalizedPageUrl', {
            normalizedPageUrl: url.normalizedPageUrl,
            updatedWhen: url.updatedWhen,
        })
    }

    private async findBlueskyPostByAuthorDidAndRecordKey(
        params: Pick<
            BlueskyPostDoc,
            'blueskyPostAuthorDid' | 'blueskyPostRecordKey'
        >,
    ): Promise<(BlueskyPostDoc & { id: string }) | null> {
        return this.operation('findBlueskyPostByAuthorDidAndRecordKey', {
            blueskyPostAuthorDid: params.blueskyPostAuthorDid,
            blueskyPostRecordKey: params.blueskyPostRecordKey,
        })
    }

    private async findBlueskyPostLinksByNormalizedPageUrl(params: {
        normalizedPageUrl: string
    }): Promise<BlueskyPostLinkDoc[]> {
        return this.operation('findBlueskyPostLinksByNormalizedPageUrl', {
            normalizedPageUrl: params.normalizedPageUrl,
        })
    }

    private async findBlueskyPostsByIds(params: {
        ids: string[]
    }): Promise<BlueskyPostDoc[]> {
        return this.operation('findBlueskyPostsByIds', {
            ids: params.ids,
        })
    }

    deletePost: PageUrlStoreStorageModuleInterface['deletePost'] = async (
        post,
    ) => {
        let postDoc = await this.findBlueskyPostByAuthorDidAndRecordKey({
            blueskyPostAuthorDid: post.authorDid,
            blueskyPostRecordKey: post.postRecordKey,
        })
        if (postDoc == null) {
            return
        }

        let links = (await this.operation('findBlueskyPostLinksByPostId', {
            blueskyPostId: postDoc.id,
        })) as Array<BlueskyPostLinkDoc & { id: string }>

        await this.operation('deleteBlueskyPostLinks', {
            ids: links.map((link) => link.id),
        })
        await this.operation('deleteBlueskyPost', { id: postDoc.id })
    }

    indexPostWithLinksForJetstream: PageUrlStoreStorageModuleInterface['indexPostWithLinksForJetstream'] =
        async (post, opts) => {
            let now = opts?.now ?? Date.now()
            let linksToNormalizedPageUrls = Object.fromEntries(
                post.links.map((link) => [link, normalizeUrl(link)]),
            )

            let uniqueNormalizedPageUrls = [
                ...new Set(Object.values(linksToNormalizedPageUrls)),
            ]

            await Promise.all(
                uniqueNormalizedPageUrls.map((url) =>
                    this.createNormalizedPageUrl({
                        normalizedPageUrl: url,
                        updatedWhen: now,
                    }),
                ),
            )

            let { id } = await this.createBlueskyPost({
                blueskyPostRecordKey: post.postRecordKey,
                blueskyPostAuthorDid: post.authorDid,
                blueskyParentPostRecordKey: post.parentPostRecordKey,
                blueskyParentPostAuthorDid: post.parentPostAuthorDid,
                languages: post.languages,
                createdWhen: post.createdWhen.valueOf(),
            })

            await Promise.all(
                post.links
                    .map((link) => linksToNormalizedPageUrls[link])
                    .filter((normalizedPageUrl) => normalizedPageUrl !== null)
                    .map((normalizedPageUrl) =>
                        this.createBlueskyPostLink({
                            blueskyPostId: id,
                            normalizedPageUrl,
                        }),
                    ),
            )
        }

    indexPostsWithLinksForBackfill: PageUrlStoreStorageModuleInterface['indexPostsWithLinksForBackfill'] =
        async (posts, opts) => {
            let backfillDate = opts?.now ?? Date.now()
            let linksToNormalizedPageUrls: { [key: string]: string } = {}
            for (let post of posts) {
                for (let link of post.links) {
                    try {
                        let normalizedLink = normalizeUrl(link)
                        linksToNormalizedPageUrls[link] = normalizedLink
                    } catch (error) {
                        console.error(`Failed to normalize URL: ${link}`, error)
                    }
                }
            }

            let uniqueNormalizedPageUrls = [
                ...new Set(Object.values(linksToNormalizedPageUrls)),
            ]
            if (uniqueNormalizedPageUrls.length === 0) {
                return
            }

            await Promise.all(
                uniqueNormalizedPageUrls.map((url) =>
                    this.createNormalizedPageUrl({
                        normalizedPageUrl: url,
                        updatedWhen: backfillDate,
                    }),
                ),
            )

            await Promise.all(
                posts.map(async (post) => {
                    let { id } = await this.createBlueskyPost({
                        blueskyPostRecordKey: post.postRecordKey,
                        blueskyPostAuthorDid: post.authorDid,
                        blueskyParentPostRecordKey: post.parentPostRecordKey,
                        blueskyParentPostAuthorDid: post.parentPostAuthorDid,
                        languages: post.languages,
                        createdWhen: post.createdWhen.valueOf(),
                    })

                    await Promise.all(
                        post.links
                            .map((link) => linksToNormalizedPageUrls[link])
                            .filter(
                                (normalizedPageUrl) =>
                                    normalizedPageUrl !== null,
                            )
                            .map((normalizedPageUrl) =>
                                this.createBlueskyPostLink({
                                    blueskyPostId: id,
                                    normalizedPageUrl,
                                }),
                            ),
                    )
                }),
            )
        }

    findBlueskyPostsByNormalizedPageUrl: PageUrlStoreStorageModuleInterface['findBlueskyPostsByNormalizedPageUrl'] =
        async (params) => {
            let links =
                await this.findBlueskyPostLinksByNormalizedPageUrl(params)
            if (links.length === 0) {
                return []
            }

            return this.findBlueskyPostsByIds({
                ids: links.map((link) => link.blueskyPostId),
            })
        }
}
