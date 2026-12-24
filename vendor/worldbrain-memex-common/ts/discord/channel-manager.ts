import { DISCORD_LIST_USER_ID } from '../chat-bots/constants'
import type { DiscordChannelManagerInterface } from './types'
import type { FunctionsBackendStorageModules } from '../firebase-backend/types'
import { getListShareUrl } from '../content-sharing/utils'
import { SharedListReference, SharedListRoleID } from '../content-sharing/types'

interface DiscordChannelManagerDependencies {
    storageModules: Pick<
        FunctionsBackendStorageModules,
        'discord' | 'contentSharing'
    >
}

export class DiscordChannelManager implements DiscordChannelManagerInterface {
    constructor(private deps: DiscordChannelManagerDependencies) {}

    enableChannel: DiscordChannelManagerInterface['enableChannel'] = async ({
        channelName,
        channelId,
        guildName,
        guildId,
    }) => {
        const { storageModules } = this.deps

        const existingDiscordList = await storageModules.discord.findDiscordList(
            {
                channelId,
                guildId,
            },
        )

        if (existingDiscordList) {
            const [collabKey] = await storageModules.contentSharing.getListKeys(
                {
                    listReference: {
                        type: 'shared-list-reference',
                        id: existingDiscordList.sharedList,
                    },
                },
            )
            let collabKeyString = collabKey?.reference.id
            let changed: boolean | 'new-collab-key' = false

            // If there's no collab key, this list was made prior to the auto-collab key support. Thus needs to have one made
            if (collabKeyString == null) {
                const {
                    keyString,
                } = await storageModules.contentSharing.createListKey({
                    key: { roleID: SharedListRoleID.ReadWrite },
                    listReference: {
                        type: 'shared-list-reference',
                        id: existingDiscordList.sharedList,
                    },
                })
                collabKeyString = keyString
                changed = 'new-collab-key'
            }

            const memexSocialLink = getListShareUrl({
                remoteListId: existingDiscordList.sharedList.toString(),
                collaborationKey: collabKeyString.toString(),
            })

            if (existingDiscordList.enabled) {
                return { changed, memexSocialLink }
            }

            changed = true
            await storageModules.discord.setDiscordListEnabled({
                id: existingDiscordList.sharedList,
                isEnabled: true,
            })
            return { changed, memexSocialLink }
        }

        const sharedListReference = await storageModules.contentSharing.createSharedList(
            {
                listData: { title: channelName, platform: 'discord' },
                userReference: {
                    type: 'user-reference',
                    id: DISCORD_LIST_USER_ID,
                },
            },
        )
        const collabKey = await storageModules.contentSharing.createListKey({
            key: { roleID: SharedListRoleID.ReadWrite },
            listReference: sharedListReference,
        })
        await storageModules.discord.createDiscordList({
            channelId,
            channelName,
            guildId,
            guildName,
            sharedListReference,
            isEnabled: true,
        })
        return {
            changed: true,
            memexSocialLink: getListShareUrl({
                remoteListId: sharedListReference.id.toString(),
                collaborationKey: collabKey.keyString,
            }),
        }
    }

    disableChannel: DiscordChannelManagerInterface['disableChannel'] = async ({
        channelId,
        guildId,
    }) => {
        const { storageModules } = this.deps
        const existingDiscordList = await storageModules.discord.findDiscordList(
            {
                channelId,
                guildId,
            },
        )

        if (existingDiscordList) {
            const memexSocialLink = getListShareUrl({
                remoteListId: existingDiscordList.sharedList.toString(),
            })
            if (!existingDiscordList.enabled) {
                return { changed: false, memexSocialLink }
            }
            await storageModules.discord.setDiscordListEnabled({
                id: existingDiscordList.sharedList,
                isEnabled: false,
            })
            return { changed: true, memexSocialLink }
        }

        return { changed: false, memexSocialLink: null }
    }

    listEnabledChannels: DiscordChannelManagerInterface['listEnabledChannels'] = async ({
        guildId,
    }) => {
        const { storageModules } = this.deps
        const enabledDiscordLists = await storageModules.discord.findEnabledDiscordListsByGuild(
            {
                guildId,
            },
        )
        const sharedListReferences: SharedListReference[] = enabledDiscordLists.map(
            (list) => ({
                type: 'shared-list-reference',
                id: list.sharedList,
            }),
        )
        const sharedListKeys = await storageModules.contentSharing.getListKeysByListReferences(
            sharedListReferences,
        )

        return enabledDiscordLists.map((discordList) => {
            const sharedListKey = sharedListKeys.find(
                ({ sharedList }) => sharedList.id === discordList.sharedList,
            )
            const memexSocialLink = getListShareUrl({
                remoteListId: discordList.sharedList.toString(),
                collaborationKey: sharedListKey?.reference.id.toString(),
            })
            return { channelId: discordList.channelId, memexSocialLink }
        })
    }
}
