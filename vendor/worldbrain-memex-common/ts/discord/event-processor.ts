import chunk from 'lodash/chunk'
import flatten from 'lodash/flatten'
import type * as Sentry from '@sentry/node'
import { normalizeUrl } from '../url-utils/normalize'
import { createAnnotationFromMessage } from '../chat-bots/utils'
import type StorageManager from '@worldbrain/storex/ts'
import type { OperationBatch } from '@worldbrain/storex/ts'
import type { FunctionsBackendStorageModules } from '../firebase-backend/types'
import type {
    DiscordEventProcessorInterface,
    DiscordMessageReference,
    DiscordUser,
    DiscordChannelReference,
    DiscordMessageCreateInfo,
} from './types'
import type { AutoPk } from '../storage/types'
import { extractMessageLinks } from '../chat-bots/utils'

// TODO: I removed this dep as it was interferring with the EventEmitter type somehow
// import { Message, MessageType } from 'discord.js'

type Message = any
declare enum MessageType {
    Default = 0,
    Reply = 19,
    ThreadStarterMessage = 21,
}

export interface DiscordEventProcessorDependencies {
    storageModules: Pick<FunctionsBackendStorageModules, 'discord'>
    ensureDiscordUser(params: {
        user: DiscordUser
    }): Promise<{ userId: string }>
    createDiscordContent(params: {
        context: DiscordMessageContext
        initialMessage: string
        extractedLinks: string[]
    }): Promise<void>
    getNow(): number
    sentry?: typeof Sentry
}

export interface DiscordReplyInfo {
    originalChannelId: string
    originalMessageId: string
}

export interface DiscordThreadInfo extends DiscordReplyInfo {
    normalizedPageUrls: string[]
}
export interface DiscordMessageContext {
    userId: string
    guildId: string
    channelId: string
    messageId: string
    sharedListId: AutoPk
    createdWhen: number
    // originalChannelId: string
    // originalMessageId: string
    // threadInfo?: DiscordThreadInfo
}

export class DiscordEventProcessor implements DiscordEventProcessorInterface {
    constructor(public deps: DiscordEventProcessorDependencies) {}

    async handleMessage(message: Message) {
        try {
            // When a thread is created, an empty message is sent with the message ID of the parent message as the channel ID
            // it has a reference {} with the actual channelId, parent messageId and guildId
            // future messages now use the the ID of the parent message as its channelId

            const baseInfo: DiscordMessageCreateInfo = {
                discordMessageLink: message.url,
                reference: {
                    messageId: message.id,
                    channelId: message.channelId,
                    guildId: message.guildId!,
                },
                author: {
                    id: message.author.id,
                    username: message.author.username,
                    avatar: message.author.displayAvatarURL(),
                },
                content: message.cleanContent,
            }
            if (message.type === MessageType.Default) {
                await this.processMessageCreate(baseInfo)
            } else if (message.type === MessageType.Reply) {
                const originalMessageRef = message.reference!
                const originalMessageAuthor = message.mentions.repliedUser!

                await this.processMessageCreate({
                    ...baseInfo,
                    replyTo: {
                        channelId: originalMessageRef.channelId,
                        messageId: originalMessageRef.messageId!,
                        guildId: originalMessageRef.guildId!,
                    },
                    repliedToUser: {
                        id: originalMessageAuthor.id,
                        username: originalMessageAuthor.username,
                        avatar: originalMessageAuthor.displayAvatarURL(),
                    },
                })
            } else if (message.type === MessageType.ThreadStarterMessage) {
                const originalMessageRef = message.reference!
                await this.processThreadCreate({
                    message: {
                        channelId: originalMessageRef.channelId,
                        messageId: originalMessageRef.messageId!,
                        guildId: originalMessageRef.guildId!,
                    },
                    reference: {
                        channelId: message.channelId,
                        guildId: message.guildId!,
                    },
                })
            }
        } catch (err) {
            handleException(err, this.deps.sentry)
        }
    }

    processMessageCreate: DiscordEventProcessorInterface['processMessageCreate'] =
        async (info) => {
            const { storageModules } = this.deps
            const extractedLinks = extractMessageLinks(info.content)

            const discordList = await storageModules.discord.findDiscordList(
                info.reference,
            )
            if (!extractedLinks.length || !discordList?.enabled) {
                return
            }

            const { userId } = await this.deps.ensureDiscordUser({
                user: info.author,
            })
            await this.deps.createDiscordContent({
                context: {
                    sharedListId: discordList.sharedList,
                    channelId: info.reference.channelId,
                    messageId: info.reference.messageId,
                    guildId: info.reference.guildId,
                    createdWhen: info.createdWhen ?? this.deps.getNow(),
                    userId,
                },
                initialMessage: createAnnotationFromMessage({
                    service: 'Discord',
                    content: info.content,
                    messageLink: info.discordMessageLink,
                }),
                extractedLinks,
            })
        }

    processMessageUpdate: DiscordEventProcessorInterface['processMessageUpdate'] =
        async (info) => {}

    processMessageDelete: DiscordEventProcessorInterface['processMessageDelete'] =
        async (info) => {}

    processThreadCreate: DiscordEventProcessorInterface['processThreadCreate'] =
        async (info) => {}
}

export function createDiscordEventProcessor(dependencies: {
    storage: {
        manager: StorageManager
        modules: Pick<
            FunctionsBackendStorageModules,
            'discord' | 'contentSharing'
        >
    }
    getNow(): number
    sentry?: typeof Sentry
}) {
    const {
        storage: { manager: storageManager, modules },
    } = dependencies

    return new DiscordEventProcessor({
        storageModules: modules,
        sentry: dependencies.sentry,
        getNow: dependencies.getNow,
        async ensureDiscordUser(params) {
            const platformInfo = {
                platform: 'discord',
                platformId: params.user.id,
            }
            const existing = await storageManager.operation(
                'findObject',
                'user',
                platformInfo,
            )
            if (existing) {
                return { userId: existing.id }
            }
            const { object } = await storageManager.operation(
                'createObject',
                'user',
                {
                    id: `discord:${params.user.id}`,
                    displayName: params.user.username,
                    ...platformInfo,
                },
            )
            return { userId: object.id }
        },
        async createDiscordContent(params) {
            const urls = safeMap(
                params.extractedLinks,
                (link) => ({
                    original: link,

                    normalized: normalizeUrl(link, {
                        suppressParseError: false,
                    }),
                }),
                dependencies.sentry,
            )
            if (!urls.length) {
                return
            }
            const existingSharedListEntries = flatten(
                await Promise.all(
                    chunk(urls, 10).map((urlChunk) =>
                        modules.contentSharing.getListEntriesByListAndUrls({
                            listReference: {
                                type: 'shared-list-reference',
                                id: params.context.sharedListId,
                            },
                            normalizedPageUrls: urlChunk.map(
                                (url) => url.normalized,
                            ),
                        }),
                    ),
                ),
            )
            const existingPageInfos = flatten(
                await Promise.all(
                    chunk(urls, 10).map((urlChunk) =>
                        modules.contentSharing.getPageInfosByCreatorAndUrls({
                            creatorReference: {
                                type: 'user-reference',
                                id: params.context.userId,
                            },
                            normalizedUrls: urlChunk.map(
                                (url) => url.normalized,
                            ),
                        }),
                    ),
                ),
            )
            const batch: OperationBatch = []
            const createdWhen = params.context.createdWhen

            const pushMessage = (message: {
                type: 'link' | 'reply'
                normalizedPageUrl?: string
            }) => {
                const eventPlaceholder = `discordEvent-${batch.length}`
                batch.push({
                    placeholder: eventPlaceholder,
                    operation: 'createObject',
                    collection: 'discordEvent',
                    args: {
                        type: message.type,
                        guildId: params.context.guildId,
                        channelId: params.context.channelId,
                        messageId: params.context.messageId,
                        createdWhen,
                        // originalChannelId: params.context.originalChannelId,
                        // originalMessageId: params.context.originalMessageId,
                        normalizedPageUrl: message.normalizedPageUrl,
                        sharedList: params.context.sharedListId,
                    },
                })

                if (message.type === 'link') {
                    batch.push({
                        placeholder: `discordEventAction-${batch.length}`,
                        operation: 'createObject',
                        collection: 'discordEventAction',
                        args: {},
                        replace: [
                            {
                                path: 'discordEvent',
                                placeholder: eventPlaceholder,
                            },
                        ],
                    })
                }
            }
            if (urls.length) {
                for (const url of urls) {
                    pushMessage({
                        type: 'link',
                        normalizedPageUrl: url.normalized,
                    })
                }
            } else {
                pushMessage({ type: 'reply' })
            }

            try {
                for (const url of urls) {
                    const existingEntry = existingSharedListEntries.find(
                        (entry) => entry.normalizedUrl === url.normalized,
                    )
                    if (existingEntry) {
                        await modules.contentSharing.updateListEntry({
                            listEntryReference: existingEntry.reference,
                            now: createdWhen,
                        })
                        continue
                    }

                    if (
                        !existingPageInfos.find(
                            (pageInfo) =>
                                pageInfo.pageInfo.normalizedUrl ===
                                url.normalized,
                        )
                    ) {
                        const pageInfoPlaceholder = `sharedPageInfo-${batch.length}`
                        batch.push({
                            placeholder: pageInfoPlaceholder,
                            operation: 'createObject',
                            collection: 'sharedPageInfo',
                            args: {
                                createdWhen,
                                updatedWhen: createdWhen,
                                normalizedUrl: url.normalized,
                                originalUrl: url.original,
                                fullTitle: url.normalized,
                                creator: params.context.userId,
                            },
                        })
                    }

                    batch.push({
                        placeholder: `sharedListEntry-${batch.length}`,
                        operation: 'createObject',
                        collection: 'sharedListEntry',
                        args: {
                            createdWhen,
                            updatedWhen: createdWhen,
                            entryTitle: url.normalized,
                            normalizedUrl: url.normalized,
                            originalUrl: url.original,
                            sharedList: params.context.sharedListId,
                            creator: params.context.userId,
                        },
                    })

                    const annotationPlaceholder = `sharedAnnotation-${batch.length}`
                    batch.push({
                        placeholder: annotationPlaceholder,
                        operation: 'createObject',
                        collection: 'sharedAnnotation',
                        args: {
                            createdWhen,
                            uploadedWhen: createdWhen,
                            updatedWhen: createdWhen,
                            normalizedPageUrl: url.normalized,
                            creator: params.context.userId,
                            comment: params.initialMessage,
                        },
                    })
                    batch.push({
                        placeholder: `sharedAnnotationEntry-${batch.length}`,
                        operation: 'createObject',
                        collection: 'sharedAnnotationListEntry',
                        args: {
                            createdWhen,
                            uploadedWhen: createdWhen,
                            updatedWhen: createdWhen,
                            normalizedPageUrl: url.normalized,
                            creator: params.context.userId,
                            sharedList: params.context.sharedListId,
                        },
                        replace: [
                            {
                                path: 'sharedAnnotation',
                                placeholder: annotationPlaceholder,
                            },
                        ],
                    })
                }

                await storageManager.operation('executeBatch', batch)
            } catch (err) {
                handleException(err, dependencies.sentry)
            }
        },
    })
}

function safeMap<T, U>(
    array: Array<T>,
    f: (item: T) => U,
    sentry?: typeof Sentry,
): Array<U> {
    return array
        .map((item) => {
            try {
                return f(item)
            } catch (err) {
                handleException(err, sentry)
                return null
            }
        })
        .filter((item) => !!item)
}

function handleException(err: Error, sentry?: typeof Sentry) {
    if (sentry) {
        sentry.captureException(err)
    } else {
        throw err
    }
}
