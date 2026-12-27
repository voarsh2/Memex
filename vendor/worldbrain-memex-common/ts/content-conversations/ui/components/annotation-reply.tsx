import React, { ReactNode, useRef } from 'react'
import styled from 'styled-components'
import ItemBox from '../../../common-ui/components/item-box'
import type { User } from '../../../web-interface/types/users'
import type { ConversationReply } from '../../types'
import ItemBoxBottom, {
    ItemBoxBottomAction,
} from '../../../common-ui/components/item-box-bottom'
import Markdown from '../../../common-ui/components/markdown'
import { YoutubePlayer } from '../../../services/youtube/types'
import type { EditProps } from './annotation-box'
import Icon from '../../../common-ui/components/icon'
import AnnotationEdit from './annotation-edit'
import { ImageSupportInterface } from '../../../image-support/types'
import MemexEditor, { MemexEditorInstance } from '../../../editor'
import CreationInfo, {
    CreationInfoProps,
} from '../../../common-ui/components/creation-info'

const StyledAnnotationBox = styled.div`
    font-family: ${(props) => props.theme.fonts.primary};
`

const ReplyContent = styled.div<{ variant: string }>`
    font-size: 14px;
    font-family: ${(props) => props.theme.fonts.primary};
    color: ${(props) => props.theme.colors.white};
    padding: 15px 15px 10px 15px;

    & p:first-child {
        margin-top: 0;
    }

    & p:last-child {
        margin-bottom: 0;
    }
`

const OwnerButtons = styled.div`
    position: absolute;
    display: flex;
    gap: 5px;
    right: 10px;
    bottom: 10px;
`

export interface AnnotationReplyProps {
    reply?: ConversationReply
    creatorInfo?: CreationInfoProps['creatorInfo']
    renderItemBox?: (props: {
        children: ReactNode
        variant?: 'new-item' | 'dark-mode'
        highlight?: boolean
    }) => ReactNode
    renderCreationInfo?: (props: { children: ReactNode }) => ReactNode
    variant?: 'new-item' | 'dark-mode'
    getYoutubePlayer?(): YoutubePlayer
    contextLocation?: string
    highlight?: boolean
    editProps?: EditProps
    imageSupport: ImageSupportInterface
    getRootElement: () => HTMLElement
    openImageInPreview: (imageSource: string) => Promise<void>
}

export default function AnnotationReply({
    editProps,
    ...props
}: AnnotationReplyProps) {
    const editorRef = useRef<MemexEditorInstance | null>(null)
    const renderItemBox =
        props.renderItemBox ??
        ((props) => (
            <ItemBox
                {...props}
                onMouseOver={editProps?.setAnnotationHovering(true)}
                onMouseLeave={editProps?.setAnnotationHovering(false)}
            />
        ))

    const actions: ItemBoxBottomAction[] = []

    if (editProps?.isEditing) {
        actions.push(
            {
                key: 'cancel-edit-btn',
                onClick: editProps.onEditCancel,
                tooltipText: 'Cancel changes',
                imageColor: 'prime1',
                image: 'removeX',
            },
            {
                key: 'save-edit-btn',
                onClick: () => editProps.onEditConfirm(false)(true, false),
                tooltipText: 'Save changes',
                imageColor: 'prime1',
                image: 'check',
            },
        )
    } else if (editProps?.isDeleting) {
        actions.push(
            {
                key: 'cancel-delete-btn',
                onClick: editProps.setAnnotationDeleting(false),
                tooltipText: 'Cancel delete',
                imageColor: 'prime1',
                image: 'removeX',
            },
            {
                key: 'confirm-delete-btn',
                onClick: editProps.onDeleteConfim,
                tooltipText: 'Confirm delete',
                imageColor: 'prime1',
                image: 'check',
            },
        )
    }

    return (
        <>
            {renderItemBox({
                variant: 'dark-mode',
                highlight: props.highlight,
                children: (
                    <StyledAnnotationBox>
                        {props.reply?.createdWhen && (
                            <CreationInfoBox>
                                <CreationInfo
                                    createdWhen={props.reply?.createdWhen}
                                    creatorInfo={props.creatorInfo}
                                />
                            </CreationInfoBox>
                        )}
                        {/* {editProps?.isEditing ? ( */}
                        <AnnotationEdit
                            rows={2}
                            comment={props.reply?.content}
                            onEditCancel={editProps.onEditCancel}
                            onEditConfirm={editProps.onEditConfirm}
                            onCommentChange={editProps.onCommentChange}
                            imageSupport={props.imageSupport}
                            getRootElement={props.getRootElement}
                            setEditing={() =>
                                editProps.setAnnotationEditing(true)
                            }
                            isEditMode={editProps.isEditing}
                            openImageInPreview={props.openImageInPreview}
                        />
                        {editProps &&
                            !editProps.isEditing &&
                            !editProps.isDeleting &&
                            editProps.isHovering &&
                            editProps.isOwner && (
                                <OwnerButtons data-testid="reply-owner-buttons">
                                    <Icon
                                        icon={'edit'}
                                        heightAndWidth={'18px'}
                                        borderColor={'greyScale3'}
                                        background={'greyScale1'}
                                        onClick={() =>
                                            editProps.setAnnotationEditing(true)
                                        }
                                    />
                                    <Icon
                                        icon={'trash'}
                                        heightAndWidth={'18px'}
                                        borderColor={'greyScale3'}
                                        background={'greyScale1'}
                                        onClick={editProps.setAnnotationDeleting(
                                            true,
                                        )}
                                    />
                                </OwnerButtons>
                            )}
                        {editProps.isEditing || editProps.isDeleting ? (
                            <ItemBoxBottom
                                renderCreationInfo={props.renderCreationInfo}
                                creationInfo={{
                                    createdWhen: props.reply?.createdWhen,
                                    creatorInfo: props.creatorInfo,
                                }}
                                actions={actions}
                                getRootElement={props.getRootElement}
                            />
                        ) : null}
                    </StyledAnnotationBox>
                ),
            })}
        </>
    )
}

const CreationInfoBox = styled.div`
    padding: 15px 15px 0px 15px;
`
