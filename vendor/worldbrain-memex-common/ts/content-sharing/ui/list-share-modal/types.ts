import type { UIEvent } from '../../../main-ui/classes/logic'
import type { UITaskState } from '../../../main-ui/types'
import type { UIElementServices } from '../../../services/types'
import type { SharedListRoleID } from '../../types'
import type {
    ListKeysServiceInterface,
    ListShareResult,
} from '../../../content-sharing/service/types'

export interface InviteLink {
    roleID: SharedListRoleID
    showCopyMsg?: boolean
    link: string
}

export type ListShareModalDependencies = {
    services: UIElementServices<'overlay' | 'clipboard'> & {
        listKeys: Pick<
            ListKeysServiceInterface,
            'deleteKeyLink' | 'getExistingKeyLinksForList'
        >
    }
    defaultAddLinkRole?: SharedListRoleID
    onCloseRequested: () => void
} & (
    | {
          /** Note this should be the remote list ID, not the local ID. */
          listId: string
          scheduleListShare?: never
          waitForListShareSideEffects?: never
      }
    | {
          listId?: never
          /** Define this if remote list ID is not immediately available i.e., not-yet-shared. */
          scheduleListShare: () => Promise<ListShareResult>
          waitForListShareSideEffects: () => Promise<void>
      }
)

export interface ListShareModalState {
    addLinkRoleID: SharedListRoleID
    inviteLinks: InviteLink[]
    linkDeleteIndex: number | null
    showSuccessMsg: boolean

    deleteLinkState: UITaskState
    listShareLoadState: UITaskState
    addLinkState: UITaskState
    loadState: UITaskState
}

export type ListShareModalEvent = UIEvent<{
    setAddLinkRoleID: { roleID: SharedListRoleID }
    addLink: null

    requestLinkDelete: { linkIndex: number }
    confirmLinkDelete: null
    cancelLinkDelete: null

    copyLink: { linkIndex: number }
}>
