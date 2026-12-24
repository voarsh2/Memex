import type { AutoPk } from '../storage/types'
import type { ChatEventAction, ChatEvent } from '../chat-bots/types'
import type { AutoPkStorageReference } from '../storage/references'
import type DiscordStorage from './storage'
import type UserStorage from '../user-management/storage'
import type ContentSharingStorage from '../content-sharing/storage'
import type { DiscordRetroSyncStorage } from './queue'
import type StorageManager from '@worldbrain/storex/ts'

export interface DiscordBotStorageModules {
    users: UserStorage
    discord: DiscordStorage
    contentSharing: ContentSharingStorage
    retroSync: DiscordRetroSyncStorage
}

export interface DiscordBotStorage {
    manager: StorageManager
    modules: DiscordBotStorageModules
}

export interface DiscordEventProcessorInterface {
    processMessageCreate(info: DiscordMessageCreateInfo): Promise<void>
    processMessageUpdate(info: DiscordMessageUpdateInfo): Promise<void>
    processMessageDelete(info: DiscordMessageDeleteInfo): Promise<void>
    processThreadCreate(info: DiscordThreadCreateInfo): Promise<void>
}

export interface DiscordChannelManagerInterface {
    listEnabledChannels(info: {
        guildId: string
    }): Promise<Array<{ channelId: string; memexSocialLink: string }>>
    enableChannel(info: {
        channelId: string
        channelName: string
        guildId: string
        guildName: string
    }): Promise<{
        changed: boolean | 'new-collab-key'
        memexSocialLink: string
    }>
    disableChannel(info: {
        channelId: string
        guildId: string
    }): Promise<{ changed: boolean; memexSocialLink: string | null }>
}

export interface DiscordMessageCreateInfo {
    reference: DiscordMessageReference
    author: DiscordUser
    replyTo?: DiscordMessageReference
    repliedToUser?: DiscordUser
    discordMessageLink: string
    content: string
    createdWhen?: number
}

export interface DiscordMessageUpdateInfo {
    reference: DiscordMessageReference
    replyTo?: DiscordMessageReference
    content: string
}

export interface DiscordMessageDeleteInfo {
    reference: DiscordMessageReference
}

export interface DiscordThreadCreateInfo {
    message: DiscordMessageReference
    reference: DiscordChannelReference
}

export interface DiscordUser {
    id: string
    username: string
    avatar?: string
}

export interface DiscordChannelReference {
    channelId: string
    guildId: string
}

export interface DiscordMessageReference extends DiscordChannelReference {
    messageId: string
}

export type DiscordListReference =
    AutoPkStorageReference<'discord-list-reference'>

export interface DiscordList {
    sharedList: AutoPk
    enabled: boolean
    guildId: string
    guildName: string
    channelId: string
    channelName: string
}

export type DiscordEvent = ChatEvent<{
    guildId: string
    channelId: string
    // the first channel/message in the chain of replies
    // originalChannelId: string
    // originalMessageId: string
}>

export type DiscordEventAction = ChatEventAction<{ discordEvent: AutoPk }>
