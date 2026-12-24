import {
    StorageModule,
    StorageModuleConfig,
} from '@worldbrain/storex-pattern-modules/ts'
import { STORAGE_VERSIONS } from '../../web-interface/storage/versions'
import type { SharedListReference } from '../../content-sharing/types'
import type {
    DiscordChannelReference,
    DiscordListReference,
    DiscordList,
} from '../types'
import type { AutoPk } from '../../storage/types'

export default class DiscordStorage extends StorageModule {
    getConfig(): StorageModuleConfig {
        return {
            collections: {
                discordList: {
                    version: STORAGE_VERSIONS[14].date,
                    fields: {
                        guildId: { type: 'string' },
                        guildName: { type: 'string' },
                        channelId: { type: 'string' },
                        channelName: { type: 'string' },
                        enabled: { type: 'boolean' },
                    },
                    relationships: [{ singleChildOf: 'sharedList' }],
                    indices: [
                        { field: { relationship: 'sharedList' }, pk: true },
                    ],
                },
                discordEvent: {
                    version: STORAGE_VERSIONS[14].date,
                    fields: {
                        type: { type: 'string' }, // reply or link
                        createdWhen: { type: 'timestamp' },
                        guildId: { type: 'string' },
                        channelId: { type: 'string' },
                        messageId: { type: 'string' },
                        // the first channel/message in the chain of replies
                        // originalChannelId: { type: 'string' },
                        // originalMessageId: { type: 'string' },
                        normalizedPageUrl: { type: 'string', optional: true }, // only if type === 'link'
                    },
                    relationships: [{ childOf: 'sharedList' }],
                },
                discordEventAction: {
                    version: STORAGE_VERSIONS[14].date,
                    fields: {},
                    relationships: [{ singleChildOf: 'discordEvent' }],
                },
            },
            operations: {
                createDiscordList: {
                    operation: 'createObject',
                    collection: 'discordList',
                },
                findDiscordListForGuildChannel: {
                    operation: 'findObject',
                    collection: 'discordList',
                    args: {
                        guildId: '$guildId:string',
                        channelId: '$channelId:string',
                    },
                },
                findDiscordListForSharedList: {
                    operation: 'findObject',
                    collection: 'discordList',
                    args: { sharedList: '$sharedList:string' },
                },
                findEnabledDiscordListsByGuild: {
                    operation: 'findObjects',
                    collection: 'discordList',
                    args: { enabled: true, guildId: '$guildId:string' },
                },
                updateDiscordListEnabled: {
                    operation: 'updateObjects',
                    collection: 'discordList',
                    args: [
                        { sharedList: '$id:pk' },
                        {
                            enabled: '$isEnabled:boolean',
                        },
                    ],
                },
            },
            accessRules: {
                permissions: {
                    discordList: {
                        read: { rule: true },
                    },
                },
            },
        }
    }

    async createDiscordList(params: {
        guildId: string
        guildName: string
        channelId: string
        channelName: string
        isEnabled?: boolean
        sharedListReference: SharedListReference
    }): Promise<DiscordListReference> {
        const { object } = await this.operation('createDiscordList', {
            guildId: params.guildId,
            guildName: params.guildName,
            channelId: params.channelId,
            channelName: params.channelName,
            enabled: params.isEnabled ?? false,
            sharedList: params.sharedListReference.id,
        })

        return { type: 'discord-list-reference', id: object.id }
    }

    async findDiscordListForSharedList({
        id: sharedListId,
    }: SharedListReference): Promise<DiscordList | null> {
        const list: DiscordList = await this.operation(
            'findDiscordListForSharedList',
            { sharedList: sharedListId },
        )

        return list ?? null
    }

    async findDiscordList({
        channelId,
        guildId,
    }: DiscordChannelReference): Promise<DiscordList | null> {
        const list: DiscordList = await this.operation(
            'findDiscordListForGuildChannel',
            { channelId, guildId },
        )

        return list ?? null
    }

    async findEnabledDiscordListsByGuild(params: {
        guildId: string
    }): Promise<DiscordList[]> {
        return this.operation('findEnabledDiscordListsByGuild', {
            guildId: params.guildId,
        })
    }

    async setDiscordListEnabled(params: {
        id: AutoPk
        isEnabled: boolean
    }): Promise<void> {
        await this.operation('updateDiscordListEnabled', {
            id: params.id,
            isEnabled: params.isEnabled,
        })
    }
}
