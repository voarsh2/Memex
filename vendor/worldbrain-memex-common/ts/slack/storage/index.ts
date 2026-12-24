import {
    StorageModule,
    StorageModuleConfig,
} from '@worldbrain/storex-pattern-modules/ts'
import { STORAGE_VERSIONS } from '../../web-interface/storage/versions'
import type { SharedListReference } from '../../content-sharing/types'
import type {
    SlackChannelReference,
    SlackListReference,
    SlackList,
    SlackInstall,
    SlackInstallReference,
    SlackInstallRaw,
} from '../types'
import type { AutoPk } from '../../storage/types'

export default class SlackStorage extends StorageModule {
    getConfig(): StorageModuleConfig {
        return {
            collections: {
                slackList: {
                    version: STORAGE_VERSIONS[15].date,
                    fields: {
                        workspaceId: { type: 'string' },
                        workspaceName: { type: 'string' },
                        channelId: { type: 'string' },
                        channelName: { type: 'string' },
                        enabled: { type: 'boolean' },
                    },
                    relationships: [{ singleChildOf: 'sharedList' }],
                    indices: [
                        { field: { relationship: 'sharedList' }, pk: true },
                    ],
                },
                slackEvent: {
                    version: STORAGE_VERSIONS[15].date,
                    fields: {
                        type: { type: 'string' }, // reply or link
                        createdWhen: { type: 'timestamp' },
                        workspaceId: { type: 'string' },
                        channelId: { type: 'string' },
                        messageId: { type: 'string' },
                        // the first channel/message in the chain of replies
                        // originalChannelId: { type: 'string' },
                        // originalMessageId: { type: 'string' },
                        normalizedPageUrl: { type: 'string', optional: true }, // only if type === 'link'
                    },
                    relationships: [{ childOf: 'sharedList' }],
                },
                slackEventAction: {
                    version: STORAGE_VERSIONS[15].date,
                    fields: {},
                    relationships: [{ singleChildOf: 'slackEvent' }],
                },
                slackInstall: {
                    version: STORAGE_VERSIONS[15].date,
                    fields: {
                        token: { type: 'string' },
                        botId: { type: 'string' },
                        userId: { type: 'string' },
                        // NOTE: a concat'd string of scopes, separated by ','
                        botScopes: { type: 'string' },
                        workspaceId: { type: 'string' },
                        authVersion: { type: 'string' },
                        enterpriseUrl: { type: 'string' },
                        isEnterpriseInstall: { type: 'boolean' },
                        createdWhen: { type: 'timestamp' },
                        updatedWhen: { type: 'timestamp' },
                    },
                },
            },
            operations: {
                createSlackList: {
                    operation: 'createObject',
                    collection: 'slackList',
                },
                createSlackInstall: {
                    operation: 'createObject',
                    collection: 'slackInstall',
                },
                updateSlackInstallToken: {
                    operation: 'updateObjects',
                    collection: 'slackInstall',
                    args: [
                        { workspaceId: '$workspaceId:string' },
                        {
                            token: '$token:string',
                            botScopes: '$botScopes:string',
                            updatedWhen: '$updatedWhen:number',
                        },
                    ],
                },
                findSlackListForWorkspaceChannel: {
                    operation: 'findObject',
                    collection: 'slackList',
                    args: {
                        workspaceId: '$workspaceId:string',
                        channelId: '$channelId:string',
                    },
                },
                findSlackListForSharedList: {
                    operation: 'findObject',
                    collection: 'slackList',
                    args: { sharedList: '$sharedList:string' },
                },
                findEnabledSlackListsByWorkspace: {
                    operation: 'findObjects',
                    collection: 'slackList',
                    args: { enabled: true, workspaceId: '$workspaceId:string' },
                },
                findSlackInstall: {
                    operation: 'findObject',
                    collection: 'slackInstall',
                    args: { workspaceId: '$workspaceId:string' },
                },
                updateSlackListEnabled: {
                    operation: 'updateObjects',
                    collection: 'slackList',
                    args: [
                        { sharedList: '$id:pk' },
                        {
                            enabled: '$isEnabled:boolean',
                        },
                    ],
                },
                deleteSlackInstall: {
                    operation: 'deleteObject',
                    collection: 'slackInstall',
                    args: { workspaceId: '$workspaceId:string' },
                },
            },
            accessRules: {
                permissions: {
                    slackList: {
                        read: { rule: true },
                    },
                },
            },
        }
    }

    async createSlackInstall(
        params: Omit<SlackInstall, 'id' | 'updatedWhen'>,
    ): Promise<SlackInstallReference> {
        const existing = await this.findSlackInstall(params)

        if (existing) {
            await this.operation('updateSlackInstallToken', {
                token: params.token,
                botScopes: params.botScopes.join(','),
                workspaceId: params.workspaceId,
                updatedWhen: params.createdWhen,
            })
            return { type: 'slack-install-reference', id: existing.id }
        }

        const { object } = await this.operation('createSlackInstall', {
            token: params.token,
            botId: params.botId,
            userId: params.userId,
            workspaceId: params.workspaceId,
            authVersion: params.authVersion,
            isEnterpriseInstall: params.isEnterpriseInstall,
            enterpriseUrl: params.enterpriseUrl ?? null,
            botScopes: params.botScopes.join(','),
            createdWhen: params.createdWhen,
            updatedWhen: params.createdWhen,
        })

        return { type: 'slack-install-reference', id: object.id }
    }

    async createSlackList(params: {
        workspaceId: string
        workspaceName: string
        channelId: string
        channelName: string
        isEnabled?: boolean
        sharedListReference: SharedListReference
    }): Promise<SlackListReference> {
        const { object } = await this.operation('createSlackList', {
            workspaceId: params.workspaceId,
            workspaceName: params.workspaceName,
            channelId: params.channelId,
            channelName: params.channelName,
            enabled: params.isEnabled ?? false,
            sharedList: params.sharedListReference.id,
        })

        return { type: 'slack-list-reference', id: object.id }
    }

    async findSlackInstall(
        params: Pick<SlackInstall, 'workspaceId'>,
    ): Promise<SlackInstall | null> {
        const found: SlackInstallRaw = await this.operation(
            'findSlackInstall',
            {
                workspaceId: params.workspaceId,
            },
        )
        return found
            ? {
                  ...found,
                  botScopes: found.botScopes.split(','),
                  enterpriseUrl: found.enterpriseUrl ?? undefined,
              }
            : null
    }

    async findSlackListForSharedList({
        id: sharedListId,
    }: SharedListReference): Promise<SlackList | null> {
        const list: SlackList = await this.operation(
            'findSlackListForSharedList',
            { sharedList: sharedListId },
        )

        return list ?? null
    }

    async findSlackList({
        channelId,
        workspaceId,
    }: SlackChannelReference): Promise<SlackList | null> {
        const list: SlackList = await this.operation(
            'findSlackListForWorkspaceChannel',
            { channelId, workspaceId },
        )

        return list ?? null
    }

    async findEnabledSlackListsByWorkspace(params: {
        workspaceId: string
    }): Promise<SlackList[]> {
        return this.operation('findEnabledSlackListsByWorkspace', {
            workspaceId: params.workspaceId,
        })
    }

    async setSlackListEnabled(params: {
        id: AutoPk
        isEnabled: boolean
    }): Promise<void> {
        await this.operation('updateSlackListEnabled', {
            id: params.id,
            isEnabled: params.isEnabled,
        })
    }

    async deleteSlackInstall(
        params: Pick<SlackInstall, 'workspaceId'>,
    ): Promise<void> {
        await this.operation('deleteSlackInstall', {
            workspaceId: params.workspaceId,
        })
    }
}
