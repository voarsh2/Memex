import type { AutoPk } from '../storage/types'
import type { AutoPkStorageReference } from '../storage/references'
import type UserStorage from '../user-management/storage'
import type ContentSharingStorage from '../content-sharing/storage'
import type StorageManager from '@worldbrain/storex/ts'
import type SlackStorage from './storage'
import type { SlackRetroSyncStorage } from './storage/retro-sync'
import type { ChatEventAction, ChatEvent } from '../chat-bots/types'

export interface SlackBotStorageModules {
    users: UserStorage
    slack: SlackStorage
    retroSync: SlackRetroSyncStorage
    contentSharing: ContentSharingStorage
}

export interface SlackBotStorage {
    manager: StorageManager
    modules: SlackBotStorageModules
}

export interface SlackEventProcessorInterface {
    processMessageCreate(
        info: SlackMessageCreateInfo,
        authToken?: string,
    ): Promise<void>
    processMessageUpdate(info: SlackMessageUpdateInfo): Promise<void>
    processMessageDelete(info: SlackMessageDeleteInfo): Promise<void>
    processThreadCreate(info: SlackThreadCreateInfo): Promise<void>
}

export interface SlackChannelManagerInterface {
    listEnabledChannels(info: {
        workspaceId: string
    }): Promise<Array<{ channelId: string; memexSocialLink: string }>>
    enableChannel(info: {
        channelId: string
        channelName: string
        workspaceId: string
        workspaceName: string
    }): Promise<{
        changed: boolean | 'new-collab-key'
        memexSocialLink: string
    }>
    disableChannel(info: {
        channelId: string
        workspaceId: string
    }): Promise<{ changed: boolean; memexSocialLink: string | null }>
}

export interface SlackMessageCreateInfo {
    channelId: string
    messageId: string
    workspaceId: string
    userId: string
    content: string
    messageLink: string | null
    createdWhen: number
    updatedWhen?: number
}

export interface SlackMessageUpdateInfo {}

export interface SlackMessageDeleteInfo {}

export interface SlackThreadCreateInfo {}

export interface SlackUser {
    id: string
    username: string
    avatar?: string
}

export interface SlackChannelReference {
    channelId: string
    workspaceId: string
}

export type SlackListReference = AutoPkStorageReference<'slack-list-reference'>
export type SlackInstallReference =
    AutoPkStorageReference<'slack-install-reference'>

export interface SlackList {
    sharedList: AutoPk
    enabled: boolean
    workspaceId: string
    workspaceName: string
    channelId: string
    channelName: string
}

export interface SlackInstall {
    id: AutoPk
    token: string
    workspaceId: string
    authVersion: 'v1' | 'v2'
    isEnterpriseInstall: boolean
    enterpriseUrl?: string
    createdWhen: number
    updatedWhen: number
    botScopes: string[]
    userId: string
    botId: string
}

export type SlackInstallRaw = Omit<
    SlackInstall,
    'botScopes' | 'enterpriseUrl'
> & {
    enterpriseUrl: string | null
    botScopes: string
}

export type SlackEvent = ChatEvent<{
    workspaceId: string
    channelId: string
    // the first channel/message in the chain of replies
    // originalChannelId: string
    // originalMessageId: string
}>

export type SlackEventAction = ChatEventAction<{ slackEvent: AutoPk }>
