import type { InstallationStore } from '@slack/oauth'
import type { SlackBotStorageModules } from '../types'

export class StorageInstallationStore implements InstallationStore {
    constructor(
        private storageModules: Pick<SlackBotStorageModules, 'slack'>,
    ) {}

    storeInstallation: InstallationStore['storeInstallation'] = async (
        install,
    ) => {
        const workspaceId =
            install.isEnterpriseInstall && install.enterprise != null
                ? install.enterprise.id
                : install.team.id

        if (workspaceId == null) {
            delete install.bot?.token
            throw new Error(
                `Cannot derive workspace ID to associate new install with: ${install}`,
            )
        }

        await this.storageModules.slack.createSlackInstall({
            authVersion: install.authVersion ?? 'v2',
            isEnterpriseInstall: install.isEnterpriseInstall,
            token: install.bot.token,
            createdWhen: Date.now(),
            botId: install.bot.id,
            userId: install.user.id,
            botScopes: install.bot.scopes,
            enterpriseUrl: install.enterpriseUrl,
            workspaceId,
        })
    }

    fetchInstallation: InstallationStore['fetchInstallation'] = async (
        installQuery,
    ) => {
        const workspaceId = installQuery.isEnterpriseInstall
            ? installQuery.enterpriseId
            : installQuery.teamId

        if (workspaceId == null) {
            throw new Error(
                `Cannot derive workspace ID to fetch install for: ${installQuery}`,
            )
        }

        const install = await this.storageModules.slack.findSlackInstall({
            workspaceId,
        })
        if (!install) {
            return null
        }

        return {
            tokenType: 'bot',
            appId: process.env.SLACK_APP_ID,
            authVersion: install.authVersion,
            enterpriseUrl: install.enterpriseUrl,
            isEnterpriseInstall: install.isEnterpriseInstall,
            team: install.isEnterpriseInstall
                ? undefined
                : { id: install.workspaceId },
            enterprise: install.isEnterpriseInstall
                ? { id: install.workspaceId }
                : undefined,
            bot: {
                id: install.botId,
                token: install.token,
                userId: install.userId,
                scopes: install.botScopes,
            },
            user: {
                token: undefined,
                scopes: undefined,
                id: install.userId,
            },
        }
    }

    deleteInstallation: InstallationStore['deleteInstallation'] = async (
        installQuery,
    ) => {
        const workspaceId = installQuery.isEnterpriseInstall
            ? installQuery.enterpriseId
            : installQuery.teamId

        if (workspaceId == null) {
            throw new Error(
                `Cannot derive workspace ID to delete install for: ${installQuery}`,
            )
        }

        await this.storageModules.slack.deleteSlackInstall({ workspaceId })
    }
}
