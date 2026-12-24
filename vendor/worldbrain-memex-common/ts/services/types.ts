import type { DeviceServiceInterface } from './device/types'
import type { OverlayServiceInterface } from './overlay/types'
import type { ClipboardServiceInterface } from './clipboard/types'
import type { ActivityStreamsService } from '../activity-streams/types'
import type { LogicRegistryServiceInterface } from './logic-registry/types'
import type { ListKeysServiceInterface } from '../content-sharing/service/types'
import type { ContentConversationsServiceInterface } from '../content-conversations/service/types'
import type { ContentSharingBackendInterface } from '../content-sharing/backend/types'
import type { BlueskyServiceInterface } from '../bsky/service/types'

type UIServices = 'logicRegistry' | 'device'
export type UIElementServices<Wanted extends keyof Services = never> = Pick<
    Services,
    UIServices | Wanted
>

export interface Services {
    device: DeviceServiceInterface
    bluesky: BlueskyServiceInterface
    overlay: OverlayServiceInterface
    clipboard: ClipboardServiceInterface
    activityStreams: ActivityStreamsService
    logicRegistry: LogicRegistryServiceInterface

    // Feature specific services
    contentSharing: { backend: ContentSharingBackendInterface }
    listKeys: Pick<
        ListKeysServiceInterface,
        | 'deleteKeyLink'
        | 'getExistingKeyLinksForList'
        | 'getCurrentKey'
        | 'hasCurrentKey'
        | 'processCurrentKey'
        | 'generateKeyLink'
    >
    contentConversations: ContentConversationsServiceInterface
}
