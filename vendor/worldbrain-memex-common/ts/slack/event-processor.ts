import type { App } from '@slack/bolt'
import type * as Sentry from '@sentry/node'
import chunk from 'lodash/chunk'
import flatten from 'lodash/flatten'
import type { SlackEventProcessorInterface } from './types'
import type { OperationBatch } from '@worldbrain/storex/ts'
import type StorageManager from '@worldbrain/storex/ts'
import type { FunctionsBackendStorageModules } from '../firebase-backend/types'
import {
    createAnnotationFromMessage,
    extractMessageLinks,
} from '../chat-bots/utils'
import { normalizeUrl } from '../url-utils/normalize'

export interface SlackEventProcessorDependencies {
    storageModules: Pick<FunctionsBackendStorageModules, 'slack'>
    ensureSlackUser(params: {
        slackUserId: string
        authToken?: string
    }): Promise<{ userId: string }>
    createSlackContent(params: {
        messageContext: {
            userId: string
            messageId: string
            channelId: string
            workspaceId: string
            sharedListId: string
            createdWhen: number
        }
        initialMessage: string
        extractedLinks: string[]
    }): Promise<void>
    getNow(): number
    sentry?: typeof Sentry
}

export class SlackEventProcessor implements SlackEventProcessorInterface {
    constructor(public deps: SlackEventProcessorDependencies) {}

    processMessageCreate: SlackEventProcessorInterface['processMessageCreate'] =
        async (info, authToken) => {
            const extractedLinks = extractMessageLinks(info.content)

            const slackList =
                await this.deps.storageModules.slack.findSlackList({
                    channelId: info.channelId,
                    workspaceId: info.workspaceId,
                })

            if (!extractedLinks.length || !slackList?.enabled) {
                console.log(
                    'not saving message: no extracted links or list not enabled',
                    slackList,
                )
                return
            }

            const { userId } = await this.deps.ensureSlackUser({
                slackUserId: info.userId,
                authToken,
            })
            await this.deps.createSlackContent({
                messageContext: {
                    sharedListId: slackList.sharedList.toString(),
                    messageId: info.messageId,
                    channelId: info.channelId,
                    workspaceId: info.workspaceId,
                    createdWhen: info.createdWhen ?? this.deps.getNow(),
                    userId,
                },
                initialMessage: createAnnotationFromMessage({
                    messageLink: info.messageLink,
                    content: info.content,
                    service: 'Slack',
                }),
                extractedLinks,
            })
        }

    processMessageUpdate: SlackEventProcessorInterface['processMessageUpdate'] =
        async (info) => {}

    processMessageDelete: SlackEventProcessorInterface['processMessageDelete'] =
        async (info) => {}

    processThreadCreate: SlackEventProcessorInterface['processThreadCreate'] =
        async (info) => {}
}

export function createSlackEventProcessor(dependencies: {
    storage: {
        manager: StorageManager
        modules: Pick<
            FunctionsBackendStorageModules,
            'slack' | 'contentSharing'
        >
    }
    webAPIClient: App['client']
    getNow(): number
    sentry?: typeof Sentry
}) {
    const {
        storage: { manager: storageManager, modules },
    } = dependencies

    return new SlackEventProcessor({
        storageModules: modules,
        sentry: dependencies.sentry,
        getNow: dependencies.getNow,
        async ensureSlackUser(params) {
            const platformInfo = {
                platform: 'slack',
                platformId: params.slackUserId,
            }
            const existing = await storageManager.operation(
                'findObject',
                'user',
                platformInfo,
            )
            if (existing) {
                return { userId: existing.id }
            }
            const userData = await dependencies.webAPIClient.users.info({
                user: params.slackUserId,
                token: params.authToken,
            })
            if (!userData.ok || !userData.user) {
                throw new Error(
                    `Cannot get user data from the Slack web API: ${userData.error}`,
                )
            }

            const { object } = await storageManager.operation(
                'createObject',
                'user',
                {
                    id: `slack:${params.slackUserId}`,
                    displayName: userData.user.name,
                    ...platformInfo,
                },
            )
            return { userId: object.id }
        },
        async createSlackContent(params) {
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
                                id: params.messageContext.sharedListId,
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
                                id: params.messageContext.userId,
                            },
                            normalizedUrls: urlChunk.map(
                                (url) => url.normalized,
                            ),
                        }),
                    ),
                ),
            )
            const batch: OperationBatch = []
            const createdWhen = params.messageContext.createdWhen

            const pushMessage = (message: {
                type: 'link' | 'reply'
                normalizedPageUrl?: string
            }) => {
                const eventPlaceholder = `slackEvent-${batch.length}`
                batch.push({
                    placeholder: eventPlaceholder,
                    operation: 'createObject',
                    collection: 'slackEvent',
                    args: {
                        type: message.type,
                        workspaceId: params.messageContext.workspaceId,
                        channelId: params.messageContext.channelId,
                        messageId: params.messageContext.messageId,
                        createdWhen,
                        // originalChannelId: params.messageContext.originalChannelId,
                        // originalMessageId: params.messageContext.originalMessageId,
                        normalizedPageUrl: message.normalizedPageUrl,
                        sharedList: params.messageContext.sharedListId,
                    },
                })

                if (message.type === 'link') {
                    batch.push({
                        placeholder: `slackEventAction-${batch.length}`,
                        operation: 'createObject',
                        collection: 'slackEventAction',
                        args: {},
                        replace: [
                            {
                                path: 'slackEvent',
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
                                creator: params.messageContext.userId,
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
                            sharedList: params.messageContext.sharedListId,
                            creator: params.messageContext.userId,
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
                            creator: params.messageContext.userId,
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
                            creator: params.messageContext.userId,
                            sharedList: params.messageContext.sharedListId,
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

// TODO: Move these util fns to shared module (duped in discord work)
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
