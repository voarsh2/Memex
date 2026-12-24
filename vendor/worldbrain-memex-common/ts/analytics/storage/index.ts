import {
    StorageModule,
    StorageModuleConfig,
    StorageModuleConstructorArgs,
} from '@worldbrain/storex-pattern-modules/ts'
import { UserReference } from '../../web-interface/types/users'
import { STORAGE_VERSIONS } from '../../web-interface/storage/versions'
import { AnalyticsEvent } from '../types'

export default class PersonalAnalyticsStorage extends StorageModule {
    constructor(private options: StorageModuleConstructorArgs) {
        super(options)
    }

    getConfig = (): StorageModuleConfig => ({
        collections: {
            personalAnalyticEvent: {
                version: STORAGE_VERSIONS[9].date,
                fields: {
                    createdWhen: { type: 'timestamp' },
                    type: { type: 'string' },
                    str1: { type: 'string', optional: true },
                    str2: { type: 'string', optional: true },
                    str3: { type: 'string', optional: true },
                    float1: { type: 'int', optional: true },
                    float2: { type: 'int', optional: true },
                    float3: { type: 'int', optional: true },
                    time1: { type: 'timestamp', optional: true },
                    time2: { type: 'timestamp', optional: true },
                    time3: { type: 'timestamp', optional: true },
                },
                relationships: [{ childOf: 'user' }],
                groupBy: [{ subcollectionName: 'objects', key: 'user' }],
            },
            personalAnalyticStats: {
                version: STORAGE_VERSIONS[9].date,
                fields: {
                    installedWhen: { type: 'timestamp' },
                    registeredWhen: { type: 'timestamp', optional: true },
                    uninstalledWhen: { type: 'timestamp', optional: true },
                },
                relationships: [{ childOf: 'user' }],
                indices: [{ field: { relationship: 'user' }, pk: true }],
            },
        },
        operations: {
            createPersonalAnalyticEvent: {
                operation: 'createObject',
                collection: 'personalAnalyticEvent',
            },
            createPersonalAnalyticStats: {
                operation: 'createObject',
                collection: 'personalAnalyticStats',
            },
            findPersonalAnalyticStats: {
                operation: 'findObject',
                collection: 'personalAnalyticStats',
                args: {
                    user: '$user:pk',
                },
            },
            updateStatsInstallTime: {
                operation: 'updateObjects',
                collection: 'personalAnalyticStats',
                args: [
                    { user: '$user:pk' },
                    { installTime: '$time:timestamp' },
                ],
            },
            updateStatsRegisteredlTime: {
                operation: 'updateObjects',
                collection: 'personalAnalyticStats',
                args: [
                    { user: '$user:pk' },
                    { registeredTime: '$time:timestamp' },
                ],
            },
            updateStatsUninstallTime: {
                operation: 'updateObjects',
                collection: 'personalAnalyticStats',
                args: [
                    { user: '$user:pk' },
                    { uninstallTime: '$time:timestamp' },
                ],
            },
        },
        accessRules: {
            ownership: {
                personalAnalyticEvent: {
                    field: 'user',
                    access: ['create', 'update'],
                },
                personalAnalyticStats: {
                    field: 'user',
                    access: ['create', 'update', 'read'],
                },
            },
        },
    })

    async trackEvent(params: { user: UserReference; event: AnalyticsEvent }) {
        const id = (Math.round(Date.now()) % 10).toString()
        await this.options.storageManager.operation(
            'createObject',
            'personalAnalyticEvent',
            {
                id,
                user: params.user.id,
                ...params.event,
            },
        )
    }

    async trackInstall(params: { user: UserReference; time: number }) {
        await this._updateStats(
            params.user,
            'updateStatsInstallTime',
            'installedWhen',
            params.time,
        )
    }

    async trackRegistered(params: { user: UserReference; time: number }) {
        await this._updateStats(
            params.user,
            'updateStatsRegisteredTime',
            'registeredWhen',
            params.time,
        )
    }

    async trackUninstall(params: { user: UserReference; time: number }) {
        await this._updateStats(
            params.user,
            'updateStatsUninstallTime',
            'uninstallWhen',
            params.time,
        )
    }

    async _updateStats(
        user: UserReference,
        updateOperation: string,
        field: string,
        time: number,
    ) {
        const existingStats = await this.operation(
            'findPersonalAnalyticStats',
            {
                user: user.id,
            },
        )
        if (existingStats) {
            if (existingStats[field]) {
                return
            }
            await this.operation(updateOperation, { user: user.id, time: time })
        } else {
            await this.operation('createPersonalAnalyticStats', {
                user: user.id,
                [field]: time,
            })
        }
    }
}
