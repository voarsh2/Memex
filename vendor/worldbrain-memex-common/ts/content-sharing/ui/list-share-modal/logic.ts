import {
    UILogic,
    UIEventHandler,
    loadInitial,
    executeUITask,
} from '../../../main-ui/classes/logic'
import { SharedListRoleID } from '../../types'
import {
    ListShareModalDependencies,
    ListShareModalEvent,
    ListShareModalState,
    InviteLink,
} from './types'

type EventHandler<EventName extends keyof ListShareModalEvent> = UIEventHandler<
    ListShareModalState,
    ListShareModalEvent,
    EventName
>

export default class ListShareModalLogic extends UILogic<
    ListShareModalState,
    ListShareModalEvent
> {
    static COPY_MSG_TIMEOUT = 2000
    static SUCCESS_MSG_TIMEOUT = 2000

    private listId: string

    constructor(private dependencies: ListShareModalDependencies) {
        super()
    }

    getInitialState(): ListShareModalState {
        return {
            addLinkRoleID:
                this.dependencies.defaultAddLinkRole ??
                SharedListRoleID.ReadWrite,
            listShareLoadState: 'pristine',
            deleteLinkState: 'pristine',
            addLinkState: 'pristine',
            loadState: 'pristine',
            showSuccessMsg: false,
            linkDeleteIndex: null,
            inviteLinks: [],
        }
    }

    init: EventHandler<'init'> = async ({ previousState }) => {
        await loadInitial<ListShareModalState>(this, async () => {
            const { clipboard, listKeys } = this.dependencies.services

            if (
                this.dependencies.listId == null &&
                this.dependencies.scheduleListShare == null
            ) {
                throw new Error(
                    '<ListShareModal> error: Please define at least one of `props.listId` or `props.shareList`',
                )
            }

            await executeUITask<ListShareModalState>(
                this,
                'addLinkState',
                async () => {
                    if (this.dependencies.scheduleListShare != null) {
                        const {
                            remoteListId,
                            links,
                        } = await this.dependencies.scheduleListShare()
                        this.listId = remoteListId

                        this.emitMutation({
                            inviteLinks: { $push: links },
                            showSuccessMsg: { $set: true },
                        })

                        await clipboard.copy(links[0].link)
                    } else if (this.dependencies.listId != null) {
                        const {
                            links,
                        } = await listKeys.getExistingKeyLinksForList({
                            listReference: {
                                id: this.dependencies.listId,
                                type: 'shared-list-reference',
                            },
                        })

                        this.emitMutation({
                            inviteLinks: { $set: links },
                        })
                    }
                },
            )
        })

        if (this.dependencies.waitForListShareSideEffects != null) {
            await executeUITask(this, 'listShareLoadState', async () => {
                await this.dependencies.waitForListShareSideEffects()
            })
        }
    }

    setAddLinkRoleID: EventHandler<'setAddLinkRoleID'> = ({ event }) => {
        this.emitMutation({ addLinkRoleID: { $set: Number(event.roleID) } })
    }

    addLink: EventHandler<'addLink'> = async ({ previousState }) => {
        const { clipboard, listKeys } = this.dependencies.services
        const roleID = previousState.addLinkRoleID

        // TODO: Update this logic if we ever bring it back
        // await executeUITask<ListShareModalState>(
        //     this,
        //     'addLinkState',
        //     async () => {
        //         if (
        //             roleID === SharedListRoleID.Commenter &&
        //             previousState.inviteLinks
        //                 .map((link) => link.roleID)
        //                 .includes(SharedListRoleID.Commenter)
        //         ) {
        //             throw new Error('Cannot create multiple reader links')
        //         }

        //         if (!this.listId && 'shareList' in this.dependencies) {
        //             const { listId } = await this.dependencies.scheduleListShare()
        //             this.listId = listId
        //         }

        //         const { link } = await listKeys.generateKeyLink({
        //             key: { roleID },
        //             listReference: {
        //                 id: this.listId,
        //                 type: 'shared-list-reference',
        //             },
        //         })

        //         const newLinks: InviteLink[] = [{ link, roleID }]

        //         // Also create reader link if non-reader link is the first being created
        //         if (
        //             !previousState.inviteLinks.length &&
        //             roleID !== SharedListRoleID.Commenter
        //         ) {
        //             const commenterLink = await listKeys.generateKeyLink({
        //                 key: { roleID: SharedListRoleID.Commenter },
        //                 listReference: {
        //                     id: this.listId,
        //                     type: 'shared-list-reference',
        //                 },
        //             })

        //             newLinks.unshift({
        //                 link: commenterLink.link,
        //                 roleID: SharedListRoleID.Commenter,
        //             })

        //             const contributorLink = await listKeys.generateKeyLink({
        //                 key: { roleID: SharedListRoleID.ReadWrite },
        //                 listReference: {
        //                     id: this.listId,
        //                     type: 'shared-list-reference',
        //                 },
        //             })

        //             newLinks.unshift({
        //                 link: contributorLink.link,
        //                 roleID: SharedListRoleID.ReadWrite,
        //             })
        //         }

        //         this.emitMutation({
        //             inviteLinks: { $push: newLinks },
        //             showSuccessMsg: { $set: true },
        //         })

        //         await clipboard.copy(link)
        //     },
        // )

        setTimeout(
            () => this.emitMutation({ showSuccessMsg: { $set: false } }),
            ListShareModalLogic.SUCCESS_MSG_TIMEOUT,
        )
    }

    requestLinkDelete: EventHandler<'requestLinkDelete'> = ({
        event,
        previousState,
    }) => {
        if (
            previousState.inviteLinks[event.linkIndex].roleID ===
            SharedListRoleID.Commenter
        ) {
            return
        }

        this.emitMutation({
            linkDeleteIndex: { $set: event.linkIndex },
        })
    }

    cancelLinkDelete: EventHandler<'cancelLinkDelete'> = () => {
        this.emitMutation({ linkDeleteIndex: { $set: null } })
    }

    confirmLinkDelete: EventHandler<'confirmLinkDelete'> = async ({
        previousState: { linkDeleteIndex, inviteLinks },
    }) => {
        const { listKeys } = this.dependencies.services
        if (linkDeleteIndex == null) {
            throw new Error(
                'Index of link to delete is not set - cannot confirm deletion',
            )
        }
        await executeUITask<ListShareModalState>(
            this,
            'deleteLinkState',
            async () => {
                await listKeys.deleteKeyLink({
                    link: inviteLinks[linkDeleteIndex].link,
                    listReference: {
                        id: this.listId,
                        type: 'shared-list-reference',
                    },
                })

                this.emitMutation({
                    linkDeleteIndex: { $set: null },
                    inviteLinks: {
                        $apply: (links: InviteLink[]) => [
                            ...links.slice(0, linkDeleteIndex),
                            ...links.slice(linkDeleteIndex + 1),
                        ],
                    },
                })
            },
        )
    }

    copyLink: EventHandler<'copyLink'> = async ({ event, previousState }) => {
        const { clipboard } = this.dependencies.services
        const inviteLink = previousState.inviteLinks[event.linkIndex]

        if (inviteLink == null) {
            throw new Error('Link to copy does not exist - cannot copy')
        }

        await clipboard.copy(inviteLink.link)
        this.emitMutation({
            inviteLinks: { [event.linkIndex]: { showCopyMsg: { $set: true } } },
        })

        setTimeout(
            () =>
                this.emitMutation({
                    inviteLinks: {
                        [event.linkIndex]: { showCopyMsg: { $set: false } },
                    },
                }),
            ListShareModalLogic.COPY_MSG_TIMEOUT,
        )
    }
}
