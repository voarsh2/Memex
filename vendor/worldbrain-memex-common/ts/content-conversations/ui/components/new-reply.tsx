import React from 'react'
import styled, { css } from 'styled-components'

import LoadingIndicator from '../../../common-ui/components/loading-indicator'
import ErrorBox from '../../../common-ui/components/error-box'
import { keyPressAction } from '../../../common-ui/utils/dom-events'
import { NewReplyState } from '../types'
import MemexEditor, { MemexEditorInstance } from '../../../editor'
import Icon from '../../../common-ui/components/icon'
import { YoutubePlayer } from '../../../services/youtube/types'
import { ImageSupportInterface } from '../../../image-support/types'

const NewReplyActions = styled.div`
    display: flex;
    font-family: ${(props) => props.theme.fonts.primary};
    justify-content: flex-start;
    width: fill-available;
    grid-gap: 5px;
    margin: 5px 0 5px 0;
`

const ReplyEditor = styled(MemexEditor)<Pick<NewReplyState, 'saveState'>>`
    display: ${(props) => (props.saveState === 'running' ? 'none' : 'flex')};
    background: ${(props) => props.theme.colors.black} !important;
    z-index: 10;
`

const ReplyEditorContainer = styled.div`
    display: flex;
    justify-content: center;
    align-items: center;
    width: fill-available;
    border-radius: 8px;
    font-size: 14px;
    flex-direction: column;
`

const ReplyContainerFooter = styled.div`
    display: flex;
    justify-content: flex-start;
    align-items: center;
    width: fill-available;
    z-index: 9;
`

const LoadingIndicatorBox = styled.div`
    width: 20px;
    height: 20px;
    display: flex;
    align-items: center;
    justify-content: center;
`

const ErrorMessage = styled.div`
    color: ${(props) => props.theme.colors.warning};
    display: flex;
    align-items: center;
    grid-gap: 5px;
`

const ReplyEditorBox = styled.div`
    display: flex;
    z-index: 10;
    width: fill-available;
`

export interface NewReplyEventHandlers {
    onNewReplyEdit?(event: { content: string }): void
    onNewReplyInitiate?(): void
    onNewReplyConfirm?(): void
    onNewReplyCancel?(): void
}

export default class NewReply extends React.Component<
    {
        placeholder: string
        newReply: NewReplyState
        openImageInPreview: (imageSource: string) => Promise<void>
        imageSupport?: ImageSupportInterface
        autoFocus?: boolean
        getYoutubePlayer?(): YoutubePlayer
        getRootElement: () => HTMLElement
    } & NewReplyEventHandlers
> {
    private editor: MemexEditorInstance | null = null

    state = {
        isDeboucingEditor: false,
    }

    setDebouncingSaveBlock = (isDeboucingEditor: boolean) => {
        this.setState({ isDeboucingEditor })
    }

    handleConfirm = () => {
        if (!this.state.isDeboucingEditor) {
            this.props.onNewReplyConfirm?.()
        }
    }

    render() {
        const { newReply } = this.props
        return (
            <>
                {newReply.saveState === 'error' && (
                    <div
                        css={css`
                            margin-bottom: 3px;
                        `}
                    >
                        <ErrorBox>
                            Something went wrong saving your reply. Please try
                            again later.
                        </ErrorBox>
                    </div>
                )}
                <ReplyEditorContainer>
                    <ReplyEditorBox>
                        <ReplyEditor
                            isDarkMode={true}
                            saveState={newReply.saveState}
                            expand={newReply.editing}
                            autoFocus={
                                this.props.autoFocus
                                    ? this.props.autoFocus
                                    : false
                            }
                            editable
                            promptPlaceholder={this.props.placeholder}
                            setEditorInstanceRef={(ref) => (this.editor = ref)}
                            markdownContent={
                                newReply.editing ? newReply.content : ''
                            }
                            getYoutubePlayer={this.props.getYoutubePlayer}
                            onContentUpdate={(content) =>
                                this.props.onNewReplyEdit?.({
                                    content,
                                })
                            }
                            openImageInPreview={this.props.openImageInPreview}
                            getRootElement={this.props.getRootElement}
                            imageSupport={this.props.imageSupport}
                            onClick={() => {
                                this.props.onNewReplyInitiate?.()
                            }}
                            setDebouncingSaveBlock={this.setDebouncingSaveBlock}
                            onKeyDown={(e) => {
                                const action = keyPressAction(e)

                                if (navigator.platform === 'MacIntel') {
                                    if (e.key === 'Enter' && e.metaKey) {
                                        this.props.onNewReplyConfirm?.()
                                        this.editor?.resetState()
                                        e.stopPropagation()

                                        if (!newReply.showReplyError) {
                                            return
                                        }
                                    }
                                    if (e.key === 'Esc' && e.metaKey) {
                                        this.editor?.resetState()
                                        e.stopPropagation()
                                        return this.handleConfirm()
                                    }
                                    if (
                                        action === 'confirm' &&
                                        newReply.content.length > 0
                                    ) {
                                        this.editor?.resetState()
                                        return this.handleConfirm()
                                    } else if (action === 'cancel') {
                                        this.editor?.resetState()
                                        return this.props.onNewReplyCancel?.()
                                    }
                                } else {
                                    if (e.key === 'Enter' && e.ctrlKey) {
                                        this.editor?.resetState()
                                        e.stopPropagation()
                                        return this.handleConfirm()
                                    }
                                    if (e.key === 'Esc' && e.ctrlKey) {
                                        this.editor?.resetState()
                                        e.stopPropagation()
                                        return this.props.onNewReplyCancel?.()
                                    }
                                    if (
                                        action === 'confirm' &&
                                        newReply.content.length > 0
                                    ) {
                                        this.editor?.resetState()
                                        return this.handleConfirm()
                                    } else if (action === 'cancel') {
                                        this.editor?.resetState()
                                        return this.props.onNewReplyCancel?.()
                                    }
                                }
                            }}
                        />
                    </ReplyEditorBox>
                    {newReply.content.length > 0 && (
                        <ReplyContainerFooter>
                            <NewReplyActions>
                                {newReply.saveState === 'running' ? (
                                    <LoadingIndicatorBox>
                                        <LoadingIndicator size={16} />
                                    </LoadingIndicatorBox>
                                ) : (
                                    <>
                                        <Icon
                                            onClick={() => {
                                                this.editor?.resetState()
                                                this.handleConfirm()
                                            }}
                                            filePath={'check'}
                                            heightAndWidth={'20px'}
                                            color={'prime1'}
                                        />
                                        <Icon
                                            onClick={() => {
                                                this.editor?.resetState()
                                                this.handleConfirm()
                                            }}
                                            filePath={'removeX'}
                                            heightAndWidth={'20px'}
                                            color={'white'}
                                        />
                                    </>
                                )}
                                {newReply.showReplyError && (
                                    <ErrorMessage>
                                        <Icon
                                            filePath="warning"
                                            heightAndWidth="20px"
                                            hoverOff
                                        />
                                        Reply not sent. Please login or sign up.
                                    </ErrorMessage>
                                )}
                            </NewReplyActions>
                        </ReplyContainerFooter>
                    )}
                </ReplyEditorContainer>
            </>
        )
    }
}
