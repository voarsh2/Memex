import { SLACK_LIST_USER_ID } from '../chat-bots/constants'
import type { SlackChannelManagerInterface } from './types'
import type { FunctionsBackendStorageModules } from '../firebase-backend/types'
import { getListShareUrl } from '../content-sharing/utils'
import { SharedListReference, SharedListRoleID } from '../content-sharing/types'

interface SlackChannelManagerDependencies {
    storageModules: Pick<
        FunctionsBackendStorageModules,
        'slack' | 'contentSharing'
    >
}

export class SlackChannelManager implements SlackChannelManagerInterface {
    constructor(private deps: SlackChannelManagerDependencies) {}

    enableChannel: SlackChannelManagerInterface['enableChannel'] = async ({
        channelName,
        channelId,
        workspaceName,
        workspaceId,
    }) => {
        const { storageModules } = this.deps

        const existingSlackList = await storageModules.slack.findSlackList({
            channelId,
            workspaceId,
        })

        if (existingSlackList) {
            const listReference: SharedListReference = {
                type: 'shared-list-reference',
                id: existingSlackList.sharedList,
            }
            const [collabKey] = await storageModules.contentSharing.getListKeys(
                { listReference },
            )
            let collabKeyString = collabKey?.reference.id
            let changed: boolean | 'new-collab-key' = false

            // If there's no collab key, this list was made prior to the auto-collab key support. Thus needs to have one made
            if (collabKeyString == null) {
                const { keyString } =
                    await storageModules.contentSharing.createListKey({
                        key: { roleID: SharedListRoleID.ReadWrite },
                        listReference,
                    })
                collabKeyString = keyString
                changed = 'new-collab-key'
            }

            const memexSocialLink = getListShareUrl({
                remoteListId: existingSlackList.sharedList.toString(),
                collaborationKey: collabKeyString.toString(),
            })

            if (existingSlackList.enabled) {
                return { changed, memexSocialLink }
            }

            changed = true
            await storageModules.slack.setSlackListEnabled({
                id: existingSlackList.sharedList,
                isEnabled: true,
            })
            return { changed, memexSocialLink }
        }

        const sharedListReference =
            await storageModules.contentSharing.createSharedList({
                listData: { title: channelName, platform: 'slack' },
                userReference: {
                    type: 'user-reference',
                    id: SLACK_LIST_USER_ID,
                },
            })
        const collabKey = await storageModules.contentSharing.createListKey({
            key: { roleID: SharedListRoleID.ReadWrite },
            listReference: sharedListReference,
        })
        await storageModules.slack.createSlackList({
            channelId,
            channelName,
            workspaceId,
            workspaceName,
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

    disableChannel: SlackChannelManagerInterface['disableChannel'] = async ({
        channelId,
        workspaceId,
    }) => {
        const { storageModules } = this.deps
        const existingSlackList = await storageModules.slack.findSlackList({
            channelId,
            workspaceId,
        })

        if (existingSlackList) {
            const memexSocialLink = getListShareUrl({
                remoteListId: existingSlackList.sharedList.toString(),
            })
            if (!existingSlackList.enabled) {
                return { changed: false, memexSocialLink }
            }
            await storageModules.slack.setSlackListEnabled({
                id: existingSlackList.sharedList,
                isEnabled: false,
            })
            return { changed: true, memexSocialLink }
        }

        return { changed: false, memexSocialLink: null }
    }

    listEnabledChannels: SlackChannelManagerInterface['listEnabledChannels'] =
        async ({ workspaceId }) => {
            const { storageModules } = this.deps
            const enabledSlackLists =
                await storageModules.slack.findEnabledSlackListsByWorkspace({
                    workspaceId,
                })
            const sharedLists =
                await storageModules.contentSharing.getListsByReferences(
                    enabledSlackLists.map((list) => ({
                        type: 'shared-list-reference',
                        id: list.sharedList,
                    })),
                )

            return enabledSlackLists.map((slackList) => {
                const sharedList = sharedLists.find(
                    ({ reference }) => reference.id === slackList.sharedList,
                )
                const memexSocialLink = getListShareUrl({
                    remoteListId: sharedList.reference.id.toString(),
                })
                return { channelId: slackList.channelId, memexSocialLink }
            })
        }
}
