import type { ServerAccess } from '@worldbrain/memex-common/ts/sync-server/auth'
import { checkServerUrl } from '@worldbrain/memex-common/ts/sync-server/client'

/** Stable identity for checkpoints and work that must not cross accounts. */
export const accountKey = (access: Pick<ServerAccess, 'client' | 'userId'>) =>
    `${checkServerUrl(access.client.server.url)}:${access.userId}`
