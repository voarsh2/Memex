import omit from 'lodash/omit'
import groupBy from 'lodash/groupBy'
import orderBy from 'lodash/orderBy'
import {
    StorageModule,
    StorageModuleConfig,
    StorageModuleConstructorArgs,
} from '@worldbrain/storex-pattern-modules/ts'
import { STORAGE_VERSIONS } from '../../web-interface/storage/versions'
import { UserReference } from '../../web-interface/types/users'
import {
    SharedAnnotationReference,
    SharedListReference,
} from '../../content-sharing/types'
import {
    ConversationReply,
    ConversationThread,
} from '../../web-interface/types/storex-generated/content-conversations'
import ContentSharingStorage from '../../content-sharing/storage'
import {
    PreparedAnnotationReply as PreparedReply,
    CreateConversationReplyParams,
    PreparedAnnotationReplies,
    PreparedThread,
} from './types'
import {
    ConversationReplyReference,
    ConversationThreadReference,
} from '../types'
import { augmentObjectWithReferences } from '../../storage/references'
import { fetchInChunks } from '../../storage/utils'
import type { AutoPk } from '../../storage/types'

type RawReply = ConversationReply & {
    id: AutoPk
    previousReply?: AutoPk
    sharedPageInfo: AutoPk
    sharedAnnotation: AutoPk
    sharedList: AutoPk
    user: AutoPk
}

type RawThread = ConversationThread & {
    id: AutoPk
    sharedAnnotation: AutoPk
    sharedList: AutoPk | null
    pageCreator: AutoPk
}

export default class ContentConversationStorage extends StorageModule {
    constructor(
        private options: StorageModuleConstructorArgs & {
            autoPkType: 'number' | 'string'
            contentSharing: ContentSharingStorage
        },
    ) {
        super(options)
    }

    getConfig = (): StorageModuleConfig => ({
        collections: {
            conversationThread: {
                version: STORAGE_VERSIONS[6].date,
                fields: {
                    updatedWhen: { type: 'timestamp' },
                    normalizedPageUrl: { type: 'string' },
                },
                relationships: [
                    { childOf: 'user', alias: 'pageCreator' },
                    { childOf: 'sharedAnnotation' },
                    { childOf: 'sharedList' },
                ],
            },
            conversationReply: {
                version: STORAGE_VERSIONS[6].date,
                fields: {
                    createdWhen: { type: 'timestamp' },
                    normalizedPageUrl: { type: 'string' },
                    content: { type: 'string' },
                },
                relationships: [
                    { childOf: 'user' },
                    { childOf: 'conversationReply', alias: 'previousReply' },
                    { childOf: 'user', alias: 'pageCreator' },
                    { childOf: 'conversationThread' },
                    { childOf: 'sharedAnnotation' },
                    { childOf: 'sharedList' },
                ],
                groupBy: [
                    { subcollectionName: 'replies', key: 'sharedAnnotation' },
                ],
            },
        },
        operations: {
            createThread: {
                collection: 'conversationThread',
                operation: 'createObject',
            },
            createReply: {
                collection: 'conversationReply',
                operation: 'createObject',
            },
            findRepliesByCreatorAndPageUrl: {
                operation: 'findObjects',
                collection: 'conversationReply',
                args: {
                    pageCreator: '$pageCreator:pk',
                    normalizedPageUrl: '$normalizedPageUrl:string',
                },
            },
            findRepliesByAnnotation: {
                operation: 'findObjects',
                collection: 'conversationReply',
                args: {
                    sharedAnnotation: '$sharedAnnotation:pk',
                    sharedList: '$sharedList:string',
                },
            },
            findRepliesByAnnotations: {
                operation: 'findObjects',
                collection: 'conversationReply',
                args: {
                    sharedAnnotation: { $in: '$sharedAnnotations:pk' },
                    sharedList: '$sharedList:string',
                },
            },
            findReplyById: {
                operation: 'findObject',
                collection: 'conversationReply',
                args: {
                    id: '$id:pk',
                    sharedAnnotation: '$sharedAnnotation:pk',
                },
            },
            findThreadByAnnotation: {
                operation: 'findObject',
                collection: 'conversationThread',
                args: {
                    sharedList: '$sharedList:string',
                    sharedAnnotation: '$sharedAnnotation:pk',
                },
            },
            findThreadsByAnnotations: {
                operation: 'findObjects',
                collection: 'conversationThread',
                args: {
                    sharedList: '$sharedList:string',
                    sharedAnnotation: { $in: '$sharedAnnotations:array:pk' },
                },
            },
            editReplyById: {
                collection: 'conversationReply',
                operation: 'updateObjects',
                args: [
                    {
                        id: '$id:pk',
                        sharedAnnotation: '$sharedAnnotation:string',
                    },
                    {
                        content: '$content:string',
                    },
                ],
            },
            deleteReplyById: {
                collection: 'conversationReply',
                operation: 'deleteObjects',
                args: {
                    id: '$id:pk',
                    sharedAnnotation: '$sharedAnnotation:string',
                },
            },
        },
        accessRules: {
            ownership: {
                conversationReply: {
                    field: 'user',
                    access: ['create', 'update', 'delete'],
                },
            },
            permissions: {
                conversationThread: {
                    read: { rule: true },
                    create: { rule: true },
                },
                conversationReply: { read: { rule: true } },
            },
        },
    })

    async getOrCreateThread(params: {
        pageCreatorReference: UserReference
        annotationReference: SharedAnnotationReference
        normalizedPageUrl: string
        sharedListReference: SharedListReference | null
    }) {
        let thread = await this.operation('findThreadByAnnotation', {
            sharedAnnotation: params.annotationReference.id,
            sharedList: params.sharedListReference?.id ?? null,
        })
        if (!thread) {
            thread = (
                await this.operation('createThread', {
                    sharedAnnotation:
                        this.options.contentSharing._idFromReference(
                            params.annotationReference,
                        ),
                    sharedList: params.sharedListReference?.id ?? null,
                    updatedWhen: Date.now(),
                    pageCreator: params.pageCreatorReference.id,
                    normalizedPageUrl: params.normalizedPageUrl,
                })
            ).object
        }

        return augmentObjectWithReferences<
            ConversationThread,
            ConversationThreadReference,
            {}
        >(thread, 'conversation-thread-reference', {})
    }

    async createReply(params: CreateConversationReplyParams): Promise<{
        reference: ConversationReplyReference
        threadReference: ConversationThreadReference
    }> {
        const content = params.reply.content.trim()
        if (!content.length) {
            throw new Error('Cannot create an empty reply')
        }

        // NOTE: We don't create thread and reply in parellel so the storage hook has access to both
        // the reply and the thread when the reply is created

        const thread = await this.getOrCreateThread(params)
        const { object } = await this.operation('createReply', {
            user: params.userReference.id,
            conversationThread: thread.reference.id,
            previousReply: params.previousReplyReference
                ? params.previousReplyReference.id
                : null,
            sharedAnnotation: this.options.contentSharing._idFromReference(
                params.annotationReference,
            ),
            sharedList: params.sharedListReference?.id ?? null,
            createdWhen: Date.now(),
            pageCreator: params.pageCreatorReference.id,
            normalizedPageUrl: params.normalizedPageUrl,
            content,
        })

        return {
            reference: {
                type: 'conversation-reply-reference',
                id: object.id,
            },
            threadReference: thread.reference,
        }
    }

    async getRepliesByCreatorPage(params: {
        pageCreatorReference: UserReference
        normalizedPageUrl: string
    }) {
        const rawReplies: Array<RawReply> = await this.operation(
            'findRepliesByCreatorAndPageUrl',
            {
                pageCreator: this.options.contentSharing._idFromReference(
                    params.pageCreatorReference,
                ),
                normalizedPageUrl: params.normalizedPageUrl,
            },
        )

        const grouped: {
            [annotationId: string]: Array<PreparedReply>
        } = groupBy(
            this._prepareReplies(rawReplies),
            (reply) => reply.sharedAnnotation.id,
        )

        return grouped
    }

    async getRepliesByAnnotation(params: {
        annotationReference: SharedAnnotationReference
        sharedListReference: SharedListReference | null
    }): Promise<PreparedReply[]> {
        const rawReplies: Array<RawReply> = await this.operation(
            'findRepliesByAnnotation',
            {
                sharedList: params.sharedListReference?.id ?? null,
                sharedAnnotation: this.options.contentSharing._idFromReference(
                    params.annotationReference,
                ),
            },
        )
        return this._prepareReplies(rawReplies)
    }

    async getRepliesByAnnotations({
        sharedListReference,
        annotationReferences,
        sortingFn = (a, b) => a.reply.createdWhen - b.reply.createdWhen,
    }: {
        sharedListReference: SharedListReference | null
        annotationReferences: SharedAnnotationReference[]
        sortingFn?: (a: PreparedReply, b: PreparedReply) => number
    }): Promise<PreparedAnnotationReplies> {
        const rawReplies: Array<Array<RawReply>> = await Promise.all(
            annotationReferences.map((annotationReference) =>
                this.operation('findRepliesByAnnotation', {
                    sharedList: sharedListReference?.id ?? null,
                    sharedAnnotation:
                        this.options.contentSharing._idFromReference(
                            annotationReference,
                        ),
                }),
            ),
        )

        const preparedReplies: PreparedAnnotationReplies = {}

        for (const annotationReplies of rawReplies) {
            for (const rawReply of annotationReplies) {
                preparedReplies[rawReply.sharedAnnotation] = [
                    ...(preparedReplies[rawReply.sharedAnnotation] ?? []),
                    this._prepareReply(rawReply),
                ]
            }
        }

        for (const id in preparedReplies) {
            preparedReplies[id] = preparedReplies[id].sort(sortingFn)
        }

        return preparedReplies
    }

    async getReply(params: {
        annotationReference: SharedAnnotationReference
        replyReference: ConversationReplyReference
    }) {
        const rawReply: RawReply | null = await this.operation(
            'findReplyById',
            {
                id: params.replyReference.id,
                sharedAnnotation: params.annotationReference.id,
            },
        )
        return rawReply && this._prepareReply(rawReply)
    }

    async editReply(params: {
        replyReference: ConversationReplyReference
        annotationReference: SharedAnnotationReference
        content: string
    }): Promise<void> {
        await this.operation('editReplyById', {
            content: params.content,
            id: params.replyReference.id,
            sharedAnnotation: params.annotationReference.id,
        })
    }

    async deleteReply(params: {
        replyReference: ConversationReplyReference
        annotationReference: SharedAnnotationReference
    }): Promise<void> {
        await this.operation('deleteReplyById', {
            id: params.replyReference.id,
            sharedAnnotation: params.annotationReference.id,
        })
    }

    _prepareReplies(rawReplies: Array<RawReply>) {
        return orderBy(
            rawReplies.map((rawReply) => this._prepareReply(rawReply)),
            (preparedReply) => preparedReply.reply.createdWhen,
            'asc',
        )
    }

    _prepareReply(rawReply: RawReply): PreparedReply {
        const prepared: PreparedReply = {
            reference: {
                type: 'conversation-reply-reference',
                id: rawReply.id,
            },
            previousReply: rawReply.previousReply
                ? {
                      type: 'conversation-reply-reference',
                      id: rawReply.previousReply,
                  }
                : null,
            reply: omit(rawReply, 'sharedPageInfo', 'sharedAnnotation', 'user'),
            sharedAnnotation: {
                type: 'shared-annotation-reference',
                id: rawReply.sharedAnnotation,
            },
            userReference: { type: 'user-reference', id: rawReply.user },
        }
        if (rawReply.sharedList) {
            prepared.sharedList = {
                type: 'shared-list-reference',
                id: rawReply.sharedList,
            }
        }
        return prepared
    }

    async getThreadsForAnnotations(params: {
        annotationReferences: SharedAnnotationReference[]
        sharedListReference: SharedListReference | null
    }): Promise<Array<PreparedThread>> {
        const rawThreads: RawThread[] = await fetchInChunks(
            params.annotationReferences.map((reference) => reference.id),
            (ids) =>
                this.operation('findThreadsByAnnotations', {
                    sharedList: params.sharedListReference?.id ?? null,
                    sharedAnnotations: ids,
                }),
        )
        return rawThreads.map((rawThread) => this._prepareThread(rawThread))
    }

    _prepareThread(rawThread: RawThread): PreparedThread {
        return {
            thread: omit(
                rawThread,
                'id',
                'sharedAnnotation',
                'sharedList',
                'pageCreator',
            ),
            sharedAnnotation: {
                type: 'shared-annotation-reference',
                id: rawThread.sharedAnnotation,
            },
            sharedList:
                rawThread.sharedList == null
                    ? null
                    : {
                          type: 'shared-list-reference',
                          id: rawThread.sharedList,
                      },
        }
    }
}
