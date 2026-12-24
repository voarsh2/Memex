import expect from 'expect'
import { concretizeActivity } from './utils'
import {
    SharedAnnotationReference,
    SharedPageInfoReference,
    SharedListReference,
    SharedListEntryReference,
    SharedAnnotation,
    SharedPageInfo,
    SharedListEntry,
    SharedList,
    SharedContentLocatorReference,
    SharedContentLocator,
    SharedAnnotationListEntryReference,
} from '../content-sharing/types'
import {
    ConversationReplyReference,
    ConversationReply,
    ConversationThreadReference,
} from '../content-conversations/types'
import { UserReference } from '../web-interface/types/users'
import ContentSharingStorage from '../content-sharing/storage'
import { AutoPk } from '../storage/types'
import { prepareActivityForStreamIO } from './services/getstream'
import { LocationSchemeType } from '../personal-cloud/storage/types'
import { AddActivityParams, AnnotationListEntryActivity } from './types'

function makeReference(collection: string, id: AutoPk) {
    return `ref:${collection}:${id}`
}

describe('Activity stream utils', () => {
    it('should correctly concretize annotation reply activities', async () => {
        const annotationReference: SharedAnnotationReference = {
            type: 'shared-annotation-reference',
            id: 'sar5',
        }
        const threadReference: ConversationThreadReference = {
            type: 'conversation-thread-reference',
            id: 'crr5',
        }
        const replyReference: ConversationReplyReference = {
            type: 'conversation-reply-reference',
            id: 'crr5',
        }
        const activityBase = {
            entityType: 'conversationThread' as 'conversationThread',
            entity: threadReference,
            activityType: 'conversationReply' as 'conversationReply',
            activity: {
                annotationReference,
                replyReference,
                previousReplyReference: null,
            },
        }
        const normalizedPageUrl = 'ccc.com'
        const annotation: SharedAnnotation = {
            createdWhen: Date.now(),
            updatedWhen: Date.now(),
            uploadedWhen: Date.now(),
            body: 'body',
            normalizedPageUrl,
        }
        const pageInfo: SharedPageInfo & { sourceUrl: string } = {
            createdWhen: Date.now(),
            updatedWhen: Date.now(),
            fullTitle: 'full title',
            normalizedUrl: normalizedPageUrl,
            originalUrl: 'https://ccc.com',
            sourceUrl: 'https://ccc.com',
        }
        const reply: ConversationReply & {
            previousReplyReference: ConversationReplyReference | null
        } = {
            previousReplyReference: null,
            createdWhen: Date.now(),
            content: 'reply content',
            normalizedPageUrl,
        }
        const annotationCreatorReference: UserReference = {
            type: 'user-reference',
            id: 'annot-creator',
        }
        const pageInfoReference: SharedPageInfoReference = {
            type: 'shared-page-info-reference',
            id: 'the-page',
        }
        const replyUserReference: UserReference = {
            type: 'user-reference',
            id: 'reply-creator',
        }
        const concretized = await concretizeActivity({
            storage: {
                contentSharing: {
                    getAnnotation: async () => ({
                        creatorReference: annotationCreatorReference,
                        annotation,
                    }),
                    getAnnotationEntryByReference: async () => null,
                    getPageInfoByCreatorAndUrl: async () => ({
                        creatorReference: annotationCreatorReference,
                        reference: pageInfoReference,
                        pageInfo,
                    }),
                    getListByReference: async () => null,
                    getListEntryByReference: async () => null,
                    getListEntryByListAndUrl: async () => null,
                    getContentLocatorsByUrl: async () => ({
                        references: [],
                        locators: [],
                    }),
                },
                contentConversations: {
                    getReply: async () => ({
                        reference: replyReference,
                        reply: reply,
                        sharedAnnotation: annotationReference,
                        userReference: replyUserReference,
                        previousReply: null,
                    }),
                },
                users: {
                    getUser: async (reference) => ({
                        displayName: `Name: ${reference.id}`,
                    }),
                },
            },
            ...activityBase,
        })
        expect(concretized).toEqual({
            activity: {
                normalizedPageUrl,
                pageInfo: {
                    reference: pageInfoReference,
                    ...pageInfo,
                },
                annotation: {
                    reference: annotationReference,
                    ...annotation,
                },
                annotationCreator: {
                    reference: annotationCreatorReference,
                    displayName: 'Name: annot-creator',
                },
                reply: {
                    reference: replyReference,
                    ...reply,
                },
                replyCreator: {
                    reference: replyUserReference,
                    displayName: 'Name: reply-creator',
                },
            },
        })
        expect(
            prepareActivityForStreamIO(concretized as any, {
                makeReference: (collection, id) => `ref:${collection}:${id}`,
            }),
        ).toEqual({
            activity: {
                data_annotation: 'ref:sharedAnnotation:sar5',
                data_annotationCreator: 'ref:user:annot-creator',
                data_normalizedPageUrl: 'ccc.com',
                data_pageInfo: 'ref:sharedPageInfo:the-page',
                data_reply: 'ref:conversationReply:crr5',
                data_replyCreator: 'ref:user:reply-creator',
            },
            objects: {
                conversationReply: [
                    {
                        id: 'crr5',
                        reference: 'ref:conversationReply:crr5',
                        data: reply,
                    },
                ],
                sharedAnnotation: [
                    {
                        id: 'sar5',
                        reference: 'ref:sharedAnnotation:sar5',
                        data: annotation,
                    },
                ],
                sharedPageInfo: [
                    {
                        id: 'the-page',
                        reference: 'ref:sharedPageInfo:the-page',
                        data: pageInfo,
                    },
                ],
                user: [
                    {
                        id: 'reply-creator',
                        reference: 'ref:user:reply-creator',
                        data: {
                            displayName:
                                concretized.activity.replyCreator.displayName,
                        },
                    },
                    {
                        id: 'annot-creator',
                        reference: 'ref:user:annot-creator',
                        data: {
                            displayName:
                                concretized.activity.annotationCreator
                                    .displayName,
                        },
                    },
                ],
            },
        })
    })

    it('should correctly concretize annotation reply activities for PDF pages', async () => {
        const annotationReference: SharedAnnotationReference = {
            type: 'shared-annotation-reference',
            id: 'sar5',
        }
        const threadReference: ConversationThreadReference = {
            type: 'conversation-thread-reference',
            id: 'crr5',
        }
        const replyReference: ConversationReplyReference = {
            type: 'conversation-reply-reference',
            id: 'crr5',
        }
        const activityBase = {
            entityType: 'conversationThread' as 'conversationThread',
            entity: threadReference,
            activityType: 'conversationReply' as 'conversationReply',
            activity: {
                annotationReference,
                replyReference,
                previousReplyReference: null,
            },
        }
        const normalizedPageUrl = 'memex.cloud/ct/test-fingerprint.pdf'
        const annotation: SharedAnnotation = {
            createdWhen: Date.now(),
            updatedWhen: Date.now(),
            uploadedWhen: Date.now(),
            body: 'body',
            normalizedPageUrl,
        }
        const pageInfo: SharedPageInfo & { sourceUrl: string } = {
            createdWhen: Date.now(),
            updatedWhen: Date.now(),
            fullTitle: 'full title',
            normalizedUrl: normalizedPageUrl,
            originalUrl: `https://${normalizedPageUrl}`,
            sourceUrl: `https://${normalizedPageUrl}`,
        }
        const locator: SharedContentLocator = {
            locationScheme: LocationSchemeType.NormalizedUrlV1,
            normalizedUrl: normalizedPageUrl,
            originalUrl: 'https://ccc.com',
        }
        const reply: ConversationReply & {
            previousReplyReference: ConversationReplyReference | null
        } = {
            previousReplyReference: null,
            createdWhen: Date.now(),
            content: 'reply content',
            normalizedPageUrl,
        }
        const annotationCreatorReference: UserReference = {
            type: 'user-reference',
            id: 'annot-creator',
        }
        const pageInfoReference: SharedPageInfoReference = {
            type: 'shared-page-info-reference',
            id: 'the-page',
        }
        const locatorReference: SharedContentLocatorReference = {
            type: 'shared-content-locator-reference',
            id: 'the-locator',
        }
        const replyUserReference: UserReference = {
            type: 'user-reference',
            id: 'reply-creator',
        }
        const concretized = await concretizeActivity({
            storage: {
                contentSharing: {
                    getAnnotation: async () => ({
                        creatorReference: annotationCreatorReference,
                        annotation,
                    }),
                    getPageInfoByCreatorAndUrl: async () => ({
                        reference: pageInfoReference,
                        creatorReference: annotationCreatorReference,
                        pageInfo,
                    }),
                    getListByReference: async () => null,
                    getListEntryByReference: async () => null,
                    getContentLocatorsByUrl: async () => ({
                        references: [locatorReference],
                        locators: [locator],
                    }),
                    getAnnotationEntryByReference: () => null,
                    getListEntryByListAndUrl: () => null,
                },
                contentConversations: {
                    getReply: async () => ({
                        reference: replyReference,
                        reply: reply,
                        sharedAnnotation: annotationReference,
                        userReference: replyUserReference,
                        previousReply: null,
                    }),
                },
                users: {
                    getUser: async (reference) => ({
                        displayName: `Name: ${reference.id}`,
                    }),
                },
            },
            ...activityBase,
        })
        expect(concretized).toEqual({
            activity: {
                normalizedPageUrl,
                pageInfo: {
                    reference: pageInfoReference,
                    ...pageInfo,
                    originalUrl: locator.originalUrl,
                },
                annotation: {
                    reference: annotationReference,
                    ...annotation,
                },
                annotationCreator: {
                    reference: annotationCreatorReference,
                    displayName: 'Name: annot-creator',
                },
                reply: {
                    reference: replyReference,
                    previousReplyReference: null,
                    ...reply,
                },
                replyCreator: {
                    reference: replyUserReference,
                    displayName: 'Name: reply-creator',
                },
            },
        })
        expect(
            prepareActivityForStreamIO(concretized as any, {
                makeReference: (collection, id) => `ref:${collection}:${id}`,
            }),
        ).toEqual({
            activity: {
                data_annotation: 'ref:sharedAnnotation:sar5',
                data_annotationCreator: 'ref:user:annot-creator',
                data_normalizedPageUrl: locator.normalizedUrl,
                data_pageInfo: 'ref:sharedPageInfo:the-page',
                data_reply: 'ref:conversationReply:crr5',
                data_replyCreator: 'ref:user:reply-creator',
            },
            objects: {
                conversationReply: [
                    {
                        id: 'crr5',
                        reference: 'ref:conversationReply:crr5',
                        data: reply,
                    },
                ],
                sharedAnnotation: [
                    {
                        id: 'sar5',
                        reference: 'ref:sharedAnnotation:sar5',
                        data: annotation,
                    },
                ],
                sharedPageInfo: [
                    {
                        id: 'the-page',
                        reference: 'ref:sharedPageInfo:the-page',
                        data: pageInfo,
                    },
                ],
                user: [
                    {
                        id: 'reply-creator',
                        reference: 'ref:user:reply-creator',
                        data: {
                            displayName:
                                concretized.activity.replyCreator.displayName,
                        },
                    },
                    {
                        id: 'annot-creator',
                        reference: 'ref:user:annot-creator',
                        data: {
                            displayName:
                                concretized.activity.annotationCreator
                                    .displayName,
                        },
                    },
                ],
            },
        })
    })

    it('should correctly concretize list entry activities', async () => {
        const listReference: SharedListReference = {
            type: 'shared-list-reference',
            id: 'shared-list-ref',
        }
        const entryReference: SharedListEntryReference = {
            type: 'shared-list-entry-reference',
            id: 'entry-ref',
        }
        const normalizedPageUrl = 'ccc.com'
        const originalPageUrl = `https://www.${normalizedPageUrl}`
        const activityBase = {
            entityType: 'sharedList' as 'sharedList',
            entity: listReference,
            activityType: 'sharedListEntry' as 'sharedListEntry',
            activity: {
                entryReference,
            },
        }
        const list: SharedList = {
            createdWhen: Date.now(),
            updatedWhen: Date.now(),
            title: 'Some shared list',
            description: 'List descr',
        }
        const listEntry: SharedListEntry = {
            createdWhen: Date.now(),
            updatedWhen: Date.now(),
            normalizedUrl: normalizedPageUrl,
            originalUrl: originalPageUrl,
            entryTitle: 'Some new entry',
        }
        const listCreatorReference: UserReference = {
            type: 'user-reference',
            id: 'list-creator',
        }
        const entryCreatorReference: UserReference = {
            type: 'user-reference',
            id: 'entry-creator',
        }
        const concretized = await concretizeActivity({
            storage: {
                contentSharing: {
                    getAnnotation: async () => null,
                    getPageInfoByCreatorAndUrl: async () => null,
                    getListByReference: async () => ({
                        reference: listReference,
                        creator: listCreatorReference,
                        ...list,
                    }),
                    getListEntryByReference: async () => ({
                        reference: entryReference,
                        creator: entryCreatorReference,
                        sharedList: listReference,
                        ...listEntry,
                    }),
                    getListEntryByListAndUrl: async () => null,
                    getAnnotationEntryByReference: async () => null,
                    getContentLocatorsByUrl: async () => ({
                        references: [],
                        locators: [],
                    }),
                },
                contentConversations: {
                    getReply: async () => null,
                },
                users: {
                    getUser: async (reference) => ({
                        displayName: `Name: ${reference.id}`,
                    }),
                },
            },
            ...activityBase,
        })
        expect(concretized).toEqual({
            activity: {
                list: {
                    reference: listReference,
                    ...list,
                },
                listCreator: {
                    reference: listCreatorReference,
                    displayName: 'Name: list-creator',
                },
                entry: {
                    reference: entryReference,
                    ...listEntry,
                },
                entryCreator: {
                    reference: entryCreatorReference,
                    displayName: 'Name: entry-creator',
                },
            },
        })
        expect(
            prepareActivityForStreamIO(concretized as any, {
                makeReference: (collection, id) => `ref:${collection}:${id}`,
            }),
        ).toEqual({
            activity: {
                data_entry: 'ref:sharedListEntry:entry-ref',
                data_entryCreator: 'ref:user:entry-creator',
                data_list: 'ref:sharedList:shared-list-ref',
                data_listCreator: 'ref:user:list-creator',
            },
            objects: {
                sharedList: [
                    {
                        id: 'shared-list-ref',
                        reference: 'ref:sharedList:shared-list-ref',
                        data: list,
                    },
                ],
                sharedListEntry: [
                    {
                        id: 'entry-ref',
                        reference: 'ref:sharedListEntry:entry-ref',
                        data: listEntry,
                    },
                ],
                user: [
                    {
                        id: 'entry-creator',
                        reference: 'ref:user:entry-creator',
                        data: {
                            displayName:
                                concretized.activity.entryCreator.displayName,
                        },
                    },
                    {
                        id: 'list-creator',
                        reference: 'ref:user:list-creator',
                        data: {
                            displayName:
                                concretized.activity.listCreator.displayName,
                        },
                    },
                ],
            },
        })
    })

    it('should correctly concretize list entry activities for PDF pages', async () => {
        const listReference: SharedListReference = {
            type: 'shared-list-reference',
            id: 'shared-list-ref',
        }
        const entryReference: SharedListEntryReference = {
            type: 'shared-list-entry-reference',
            id: 'entry-ref',
        }
        const normalizedPageUrl = 'memex.cloud/ct/test-fingerprint.pdf'
        const originalPageUrl = `https://${normalizedPageUrl}`
        const activityBase = {
            entityType: 'sharedList' as 'sharedList',
            entity: listReference,
            activityType: 'sharedListEntry' as 'sharedListEntry',
            activity: {
                entryReference,
            },
        }
        const locator: SharedContentLocator = {
            locationScheme: LocationSchemeType.NormalizedUrlV1,
            normalizedUrl: normalizedPageUrl,
            originalUrl: 'https://ccc.com',
        }
        const list: SharedList = {
            createdWhen: Date.now(),
            updatedWhen: Date.now(),
            title: 'Some shared list',
            description: 'List descr',
        }
        const listEntry: SharedListEntry = {
            createdWhen: Date.now(),
            updatedWhen: Date.now(),
            normalizedUrl: normalizedPageUrl,
            originalUrl: originalPageUrl,
            entryTitle: 'Some new entry',
        }
        const listCreatorReference: UserReference = {
            type: 'user-reference',
            id: 'list-creator',
        }
        const entryCreatorReference: UserReference = {
            type: 'user-reference',
            id: 'entry-creator',
        }
        const locatorReference: SharedContentLocatorReference = {
            type: 'shared-content-locator-reference',
            id: 'the-locator',
        }
        const concretized = await concretizeActivity({
            storage: {
                contentSharing: {
                    getAnnotation: async () => null,
                    getPageInfoByCreatorAndUrl: async () => null,
                    getListByReference: async () => ({
                        reference: listReference,
                        creator: listCreatorReference,
                        ...list,
                    }),
                    getListEntryByReference: async () => ({
                        reference: entryReference,
                        creator: entryCreatorReference,
                        sharedList: listReference,
                        ...listEntry,
                    }),
                    getContentLocatorsByUrl: async () => ({
                        references: [locatorReference],
                        locators: [locator],
                    }),
                    getAnnotationEntryByReference: () => null,
                    getListEntryByListAndUrl: () => null,
                },
                contentConversations: {
                    getReply: async () => null,
                },
                users: {
                    getUser: async (reference) => ({
                        displayName: `Name: ${reference.id}`,
                    }),
                },
            },
            ...activityBase,
        })
        expect(concretized).toEqual({
            activity: {
                list: {
                    reference: listReference,
                    ...list,
                },
                listCreator: {
                    reference: listCreatorReference,
                    displayName: 'Name: list-creator',
                },
                entry: {
                    reference: entryReference,
                    ...listEntry,
                    originalUrl: locator.originalUrl,
                },
                entryCreator: {
                    reference: entryCreatorReference,
                    displayName: 'Name: entry-creator',
                },
            },
        })
        expect(
            prepareActivityForStreamIO(concretized as any, {
                makeReference: (collection, id) => `ref:${collection}:${id}`,
            }),
        ).toEqual({
            activity: {
                data_entry: 'ref:sharedListEntry:entry-ref',
                data_entryCreator: 'ref:user:entry-creator',
                data_list: 'ref:sharedList:shared-list-ref',
                data_listCreator: 'ref:user:list-creator',
            },
            objects: {
                sharedList: [
                    {
                        id: 'shared-list-ref',
                        reference: 'ref:sharedList:shared-list-ref',
                        data: list,
                    },
                ],
                sharedListEntry: [
                    {
                        id: 'entry-ref',
                        reference: 'ref:sharedListEntry:entry-ref',
                        data: {
                            ...listEntry,
                            originalUrl: locator.originalUrl,
                        },
                    },
                ],
                user: [
                    {
                        id: 'entry-creator',
                        reference: 'ref:user:entry-creator',
                        data: {
                            displayName:
                                concretized.activity.entryCreator.displayName,
                        },
                    },
                    {
                        id: 'list-creator',
                        reference: 'ref:user:list-creator',
                        data: {
                            displayName:
                                concretized.activity.listCreator.displayName,
                        },
                    },
                ],
            },
        })
    })

    it('should concretize annotation activities', async () => {
        const normalizedPageUrl = 'ccc.com'
        const originalPageUrl = `https//www.${normalizedPageUrl}`
        const listReference: SharedListReference = {
            type: 'shared-list-reference',
            id: 'list-ref',
        }
        const listEntryReference: SharedListEntryReference = {
            type: 'shared-list-entry-reference',
            id: 'list-entry-ref',
        }
        const annotationEntryReference: SharedAnnotationListEntryReference = {
            type: 'shared-annotation-list-entry-reference',
            id: 'annot-entry-ref',
        }
        const annotationReference: SharedAnnotationReference = {
            type: 'shared-annotation-reference',
            id: 'annotation-ref',
        }
        const pageCreatorReference: UserReference = {
            type: 'user-reference',
            id: 'page-creator',
        }
        const annotationCreatorReference: UserReference = {
            type: 'user-reference',
            id: 'annotation-creator',
        }
        const activityBase: AddActivityParams<
            'sharedListEntry',
            'annotationListEntry'
        > = {
            entityType: 'sharedListEntry',
            entity: listEntryReference,
            activityType: 'annotationListEntry',
            activity: {
                annotationEntryReference,
            },
        }
        const list: SharedList = {
            createdWhen: Date.now(),
            updatedWhen: Date.now(),
            title: 'Some shared list',
            description: 'List descr',
        }
        const listEntry: SharedListEntry = {
            createdWhen: Date.now(),
            updatedWhen: Date.now(),
            normalizedUrl: normalizedPageUrl,
            originalUrl: originalPageUrl,
            entryTitle: 'Some entry',
        }
        const annotation: SharedAnnotation = {
            createdWhen: Date.now(),
            uploadedWhen: Date.now(),
            updatedWhen: Date.now(),
            normalizedPageUrl,
            body: 'Note body',
            comment: 'Note comment',
        }
        const pageInfoReference: SharedPageInfoReference = {
            type: 'shared-page-info-reference',
            id: 'the-page',
        }
        const pageInfo: SharedPageInfo & { sourceUrl: string } = {
            createdWhen: Date.now(),
            updatedWhen: Date.now(),
            fullTitle: 'full title',
            normalizedUrl: normalizedPageUrl,
            originalUrl: 'https://ccc.com',
            sourceUrl: 'https://ccc.com',
        }
        const getAnnotationEntryByReference: ContentSharingStorage['getAnnotationEntryByReference'] = async () => {
            return {
                reference: annotationEntryReference,
                createdWhen: Date.now(),
                uploadedWhen: Date.now(),
                updatedWhen: Date.now(),
                normalizedPageUrl,
                creator: annotationCreatorReference,
                sharedAnnotation: annotationReference,
                sharedList: listReference,
            }
        }
        const getListEntryByReference = async () => ({
            reference: listEntryReference,
            creator: pageCreatorReference,
            sharedList: listReference,
            ...listEntry,
        })
        const concretized = await concretizeActivity({
            storage: {
                contentSharing: {
                    getAnnotation: async () => ({
                        annotation,
                        creatorReference: annotationCreatorReference,
                    }),
                    getPageInfoByCreatorAndUrl: async () => ({
                        reference: pageInfoReference,
                        creatorReference: annotationCreatorReference,
                        pageInfo,
                    }),
                    getListByReference: async () => ({
                        reference: listReference,
                        creator: pageCreatorReference,
                        ...list,
                    }),
                    getListEntryByReference,
                    getListEntryByListAndUrl: getListEntryByReference,
                    getAnnotationEntryByReference,
                    getContentLocatorsByUrl: async () => ({
                        references: [],
                        locators: [],
                    }),
                },
                contentConversations: {
                    getReply: async () => null,
                },
                users: {
                    getUser: async (reference) => ({
                        displayName: `Name: ${reference.id}`,
                    }),
                },
            },
            ...activityBase,
        })
        const result: AnnotationListEntryActivity['result'] = {
            list: {
                reference: listReference,
                ...list,
            },
            pageInfo: {
                reference: pageInfoReference,
                ...pageInfo,
            },
            listCreator: {
                reference: pageCreatorReference,
                displayName: `Name: ${pageCreatorReference.id}`,
            },
            listEntryCreator: {
                reference: pageCreatorReference,
                displayName: `Name: ${pageCreatorReference.id}`,
            },
            annotation: {
                reference: annotationReference,
                ...annotation,
            },
            annotationCreator: {
                reference: annotationCreatorReference,
                displayName: `Name: ${annotationCreatorReference.id}`,
            },
        }
        expect(concretized).toEqual({
            activity: result,
        })
        expect(
            prepareActivityForStreamIO(concretized as any, {
                makeReference,
            }),
        ).toEqual({
            activity: {
                // "data_entry": "ref:sharedListEntry:entry-ref",
                // "data_entryCreator": "ref:user:entry-creator",
                data_list: makeReference('sharedList', listReference.id),
                data_listCreator: makeReference(
                    'user',
                    pageCreatorReference.id,
                ),
                data_listEntryCreator: makeReference(
                    'user',
                    pageCreatorReference.id,
                ),
                data_annotation: makeReference(
                    'sharedAnnotation',
                    annotationReference.id,
                ),
                data_annotationCreator: makeReference(
                    'user',
                    annotationCreatorReference.id,
                ),
                data_pageInfo: makeReference(
                    'sharedPageInfo',
                    pageInfoReference.id,
                ),
            },
            objects: {
                sharedList: [
                    {
                        id: listReference.id,
                        reference: makeReference(
                            'sharedList',
                            listReference.id,
                        ),
                        data: list,
                    },
                ],
                sharedAnnotation: [
                    {
                        id: annotationReference.id,
                        reference: makeReference(
                            'sharedAnnotation',
                            annotationReference.id,
                        ),
                        data: annotation,
                    },
                ],
                sharedPageInfo: [
                    {
                        id: pageInfoReference.id,
                        reference: makeReference(
                            'sharedPageInfo',
                            pageInfoReference.id,
                        ),
                        data: pageInfo,
                    },
                ],
                user: [
                    {
                        id: pageCreatorReference.id,
                        reference: makeReference(
                            'user',
                            pageCreatorReference.id,
                        ),
                        data: {
                            displayName:
                                concretized.activity.listCreator.displayName,
                        },
                    },
                    {
                        id: annotationCreatorReference.id,
                        reference: makeReference(
                            'user',
                            annotationCreatorReference.id,
                        ),
                        data: {
                            displayName:
                                concretized.activity.annotationCreator
                                    .displayName,
                        },
                    },
                ],
            },
        })
    })
})
