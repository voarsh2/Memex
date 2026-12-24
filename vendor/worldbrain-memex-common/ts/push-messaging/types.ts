import type { UserReference } from '../web-interface/types/users'

export type PushMessagePayload =
    | {
          type: 'downloadClientUpdates'
      }
    | {
          type: 'createFirstAnnotationListEntry'
          sharedList: string
          normalizedPageUrl: string
      }
    | {
          type: 'deleteLastAnnotationListEntry'
          sharedList: string
          normalizedPageUrl: string
      }
    | {
          type: 'createPageListEntry'
          creator: string
          sharedList: string
          normalizedPageUrl: string
          entryTitle: string
      }
    | {
          type: 'deletePageListEntry'
          sharedList: string
          normalizedPageUrl: string
      }
    | {
          type: 'followList'
          sharedList: string
      }
    | {
          type: 'unfollowList'
          sharedList: string
      }

export interface PushMessagingServiceInterface {
    sendToUser: (
        userReference: UserReference,
        payload: PushMessagePayload,
    ) => Promise<void>
}
