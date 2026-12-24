import React from 'react'
import styled, { css } from 'styled-components'
import { UIElement } from '../../../main-ui/classes'
import { SharedListRoleID } from '../../types'
import Overlay from '../../../main-ui/containers/overlay'
import Icon from '../../../common-ui/components/icon'
import Button from '../../../common-ui/components/button'
import LoadingIndicator from '../../../common-ui/components/loading-indicator'
import Select from '../../../common-ui/components/select'
import Logic from './logic'
import {
    ListShareModalDependencies,
    ListShareModalEvent,
    ListShareModalState,
    InviteLink,
} from './types'
import { sharedListRoleIDToString } from './util'
import { getViewportBreakpoint } from '../../../common-ui/styles/utils'
import IconBox from '../../../common-ui/components/icon-box'
import { PrimaryAction } from '../../../common-ui/components/PrimaryAction'

export type Props = ListShareModalDependencies

export default class ListShareModal extends UIElement<
    Props,
    ListShareModalState,
    ListShareModalEvent
> {
    constructor(props: Props) {
        super(props, { logic: new Logic(props) })
    }

    private get addBtnDisabled(): boolean {
        const { addLinkRoleID, addLinkState, inviteLinks } = this.state

        return (
            addLinkState === 'running' ||
            (inviteLinks.find(
                (link) => link.roleID === SharedListRoleID.Commenter,
            ) != null &&
                addLinkRoleID === SharedListRoleID.Commenter)
        )
    }

    private renderDeleteModal = () => {
        const viewportBreakpoint = getViewportBreakpoint(
            this.getViewportWidth(),
        )

        return (
            this.state.linkDeleteIndex != null && (
                <Overlay
                    services={this.props.services}
                    onCloseRequested={() =>
                        this.processEvent('cancelLinkDelete', null)
                    }
                >
                    <DeleteModalContainer
                        viewportBreakpoint={viewportBreakpoint}
                    >
                        <Header>Sure you want to delete this link?</Header>
                        <Text>This action cannnot be undone.</Text>
                        <div>
                            <DeleteModalBtnContainer>
                                <div>
                                    <Button
                                        type="primary-action"
                                        isDisabled={
                                            this.state.deleteLinkState ===
                                            'running'
                                        }
                                        onClick={() =>
                                            this.processEvent(
                                                'confirmLinkDelete',
                                                null,
                                            )
                                        }
                                    >
                                        Delete
                                    </Button>
                                </div>
                                <Button
                                    type="alternative-small"
                                    isDisabled={
                                        this.state.deleteLinkState === 'running'
                                    }
                                    onClick={() =>
                                        this.processEvent(
                                            'cancelLinkDelete',
                                            null,
                                        )
                                    }
                                >
                                    Cancel
                                </Button>
                            </DeleteModalBtnContainer>
                        </div>
                    </DeleteModalContainer>
                </Overlay>
            )
        )
    }

    private renderCopyableLink = ({
        link,
        roleID,
        linkIndex,
        showCopyMsg,
    }: InviteLink & { linkIndex: number }) => {
        const viewportBreakpoint = getViewportBreakpoint(
            this.getViewportWidth(),
        )

        return (
            <div>
                <LinkContainer
                    onClick={() => this.processEvent('copyLink', { linkIndex })}
                >
                    <LinkAndRoleBox viewportBreakpoint={viewportBreakpoint}>
                        <PermissionContent>
                            <PermissionBox>
                                <PermissionText
                                    viewportBreakpoint={viewportBreakpoint}
                                >
                                    <BoldText>
                                        {sharedListRoleIDToString(roleID)}{' '}
                                        Access
                                    </BoldText>
                                </PermissionText>
                                <PermissionDescription>
                                    {sharedListRoleIDToString(roleID) ===
                                        'Contributor' &&
                                        'Can view & add pages, annotations and replies'}
                                    {sharedListRoleIDToString(roleID) ===
                                        'Reader' &&
                                        'Can view this Space and reply to pages and annotations'}
                                </PermissionDescription>
                            </PermissionBox>
                            <PrimaryAction
                                icon={showCopyMsg ? 'check' : 'copy'}
                                label={showCopyMsg ? 'Copied' : 'Copy Link'}
                                size={'medium'}
                                type={'primary'}
                                onClick={() =>
                                    this.processEvent('copyLink', { linkIndex })
                                }
                            />
                        </PermissionContent>
                        <Link>{link.split('://')[1]}</Link>
                    </LinkAndRoleBox>
                </LinkContainer>
            </div>
        )
    }

    private renderInviteLinks = () => {
        if (this.state.loadState === 'running') {
            return (
                <LoadingIndicatorBox>
                    <LoadingIndicator />
                </LoadingIndicatorBox>
            )
        }

        if (
            this.state.inviteLinks.length === 0 &&
            this.state.addLinkState !== 'running'
        ) {
            return
        }

        const renderedLinks = this.state.inviteLinks.map((link, linkIndex) =>
            this.renderCopyableLink({
                ...link,
                linkIndex,
            }),
        )

        return (
            <InviteLinksBox>
                {this.state.inviteLinks.length > 0 && (
                    <div>
                        <InviteLinksContainer>
                            {renderedLinks}
                        </InviteLinksContainer>
                    </div>
                )}
            </InviteLinksBox>
        )
    }

    private renderRoleIDSelect = () => (
        <div>
            <Select
                value={this.state.addLinkRoleID}
                onChange={(roleID) =>
                    this.processEvent('setAddLinkRoleID', { roleID })
                }
                options={[
                    {
                        value: SharedListRoleID.Commenter,
                        headerText: sharedListRoleIDToString(
                            SharedListRoleID.Commenter,
                        ),
                        subText: 'Can view content and reply to notes',
                    },
                    {
                        value: SharedListRoleID.ReadWrite,
                        headerText: sharedListRoleIDToString(
                            SharedListRoleID.ReadWrite,
                        ),
                        subText:
                            'Add pages, notes, replies and delete own entries',
                    },
                ]}
            />
        </div>
    )

    private renderAddLinkMsg = () => {
        if (!this.state.showSuccessMsg && this.state.addLinkState !== 'error') {
            return
        }

        const iconField =
            this.state.addLinkState !== 'error' ? 'checkRound' : 'alertRound'
        const msgText =
            this.state.addLinkState !== 'error'
                ? 'Link created and copied to clipboard'
                : 'Only the collection creator can invite people as contributors.' //temporary solution to improve UX // TODO

        return (
            <div>
                <MsgContainer>
                    <AddMsgBox>
                        <div>
                            <Icon
                                color={
                                    iconField === 'checkRound'
                                        ? 'prime1'
                                        : 'warning'
                                }
                                icon={iconField}
                                height="20px"
                            />
                        </div>
                        <MsgText>{msgText}</MsgText>
                    </AddMsgBox>
                </MsgContainer>
            </div>
        )
    }

    render() {
        const viewportBreakpoint = getViewportBreakpoint(
            this.getViewportWidth(),
        )

        return (
            <>
                <Overlay
                    services={this.props.services}
                    onCloseRequested={this.props.onCloseRequested}
                >
                    <ModalContainer viewportBreakpoint={viewportBreakpoint}>
                        <IconBox background="light" heightAndWidth="60px">
                            <Icon
                                icon={'link'}
                                heightAndWidth="40px"
                                color="prime1"
                            />
                        </IconBox>
                        <Header>Invite by Link</Header>
                        <Text>
                            Invite other people to view or collaborate on this
                            Space
                        </Text>
                        {this.renderInviteLinks()}
                    </ModalContainer>
                </Overlay>
                {this.renderDeleteModal()}
            </>
        )
    }
}

const PermissionContent = styled.div`
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    width: 100%;
`

const ModalContainer = styled.div<{
    viewportBreakpoint: string
}>`
    width: 600px;
    height: fit-content;
    padding: 30px;
    display: flex;
    justify-content: flex-start;
    align-items: center;
    flex-direction: column;

    & * {
        font-family: ${(props) => props.theme.fonts.primary};
    }

    ${(props) =>
        (props.viewportBreakpoint === 'small' ||
            props.viewportBreakpoint === 'mobile') &&
        css`
            padding: 0px;
        `}
`

const LoadingIndicatorBox = styled.div`
    width: 100%;
    display: flex;
    justify-content: center;
    align-items: center;
    height: 260px;
`

const LinkAndRoleBox = styled.div<{
    viewportBreakpoint: string
}>`
    width: 100%;
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    grid-gap: 15px;
    align-items: flex-start;
    width: fill-available;
    ${(props) =>
        (props.viewportBreakpoint === 'small' ||
            props.viewportBreakpoint === 'mobile') &&
        css`
            display: flex;
            flex-direction: column;
            justify-content: center;
            align-items: flex-start;
        `}
`

const DeleteModalContainer = styled(ModalContainer)`
    align-items: flex-start;
    justify-content: center;

    & span {
        text-align: center;
        width: 100%;
    }

    & > div {
        width: 100%;
    }
`

const DeleteModalBtnContainer = styled.div`
    display: flex;
    width: 100%;
    justify-content: center;
`

const Header = styled.div`
    font-size: 22px;
    font-weight: 700;
    color: ${(props) => props.theme.colors.white};
    margin: 25px 0 10px 0;
`

const Text = styled.span`
    font-size: 16px;
    color: ${(props) => props.theme.colors.greyScale5};
`
const PermissionBox = styled.div`
    display: flex;
    align-items: flex-start;
    justify-content: flex-start;
    grid-gap: 5px;
    flex-direction: column;
`

const PermissionText = styled.span<{
    viewportBreakpoint: string
}>`
    font-size: 16px;
    color: ${(props) => props.theme.colors.white};
    display: flex;
    flex-direction: row;
    white-space: nowrap;
    justify-content: flex-end;
    font-weight: 800;
    grid-gap: 3px;

    ${(props) =>
        (props.viewportBreakpoint === 'small' ||
            props.viewportBreakpoint === 'mobile') &&
        css`
            padding-left: 0px;
        `}
`

const PermissionDescription = styled.div`
    color: ${(props) => props.theme.colors.greyScale5};
    font-size: 14px;
    font-weight: 300;
`

const MsgText = styled.span`
    font-size: 12px;
    color: ${(props) => props.theme.colors.prime1};
    font-weight: bold;
    display: flex;
    flex-direction: row;
`

const BoldText = styled.span`
    font-weight: bold;
    color: ${(props) => props.theme.colors.white};
`

const LinkContainer = styled.div`
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    background: ${(props) => props.theme.colors.greyScale2};
    border-radius: 12px;
    padding: 20px;
    cursor: pointer;
    width: fill-available;
`

const InviteLinksContainer = styled.div``

const AddMsgBox = styled.div`
    display: flex;
    width: 100%;
    justify-content: center;
    align-items: center;
    height: 34px;
    border-radius: 3px;
`

const InviteLinksBox = styled.div`
    width: 100%;
    margin-top: 20px;
`

const Link = styled.span`
    text-overflow: ellipsis;
    white-space: nowrap;
    overflow-x: hidden;
    scrollbar-width: none;
    font-size: 14px;
    color: ${(props) => props.theme.colors.white};
    width: fill-available;
    font-weight: 300;
    padding: 10px 20px;
    background: ${(props) =>
        props.theme.variant === 'light'
            ? props.theme.colors.greyScale3
            : props.theme.colors.greyScale3};
    border-radius: 5px;

    &::-webkit-scrollbar {
        display: none;
    }
`

const MsgContainer = styled.div`
    > div {
        width: 100%;
    }
`

const ButtonBox = styled.div`
    display: flex;
    justify-content: flex-start;
    align-items: center;
`

const PermissionDisclaimer = styled.div`
    font-size: 12px;
    color: ${(props) => props.theme.colors.prime1};
    opacity: 0.8;
`
