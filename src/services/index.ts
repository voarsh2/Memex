import MemoryStreamsService from '@worldbrain/memex-common/ts/activity-streams/services/memory'
import type { ServerStorage } from 'src/storage/types'
import type { Services } from './types'
import ListKeysService from './content-sharing'
import ContentConversationsService from './content-conversations'
import type { AuthService } from '@worldbrain/memex-common/ts/authentication/types'
import type { ActivityStreamsService } from '@worldbrain/memex-common/ts/activity-streams/types'

export function createServices(options: {
    authService: AuthService
    serverStorage: ServerStorage
    activityStreams?: ActivityStreamsService
}): Services {
    const { modules: storageModules } = options.serverStorage
    return {
        contentSharing: new ListKeysService({
            serverStorage: storageModules.contentSharing,
        }),
        contentConversations: new ContentConversationsService({
            services: { auth: options.authService },
            storage: {
                contentConversations: storageModules.contentConversations,
            },
        }),
        // The local implementation is deliberately the default.  Legacy
        // Firebase activity streams are injected by the legacy composition
        // instead of being imported into the MV3/local boot graph.
        activityStreams:
            options.activityStreams ??
            new MemoryStreamsService({
                storage: {
                    contentConversations: storageModules.contentConversations,
                    contentSharing: storageModules.contentSharing,
                    users: storageModules.users,
                },
                getCurrentUserId: async () => {
                    const currentUser =
                        await options.authService.getCurrentUser()
                    return currentUser?.id ?? null
                },
            }),
    }
}
