import React, { ReactNode, useState } from 'react'
import styled, { css } from 'styled-components'

import type { User } from '../../../web-interface/types/users'
import type {
    SharedAnnotation,
    SharedList,
    SharedListEntry,
} from '../../../content-sharing/types'
import ItemBox from '../../../common-ui/components/item-box'
import ItemBoxBottom, {
    ItemBoxBottomAction,
} from '../../../common-ui/components/item-box-bottom'
import Markdown from '../../../common-ui/components/markdown'
import type { UITaskState } from '../../../main-ui/types'
import LoadingIndicator from '../../../common-ui/components/loading-indicator'
import Icon from '../../../common-ui/components/icon'
import type { YoutubePlayer } from '../../../services/youtube/types'
import AnnotationEdit, { AnnotationEditEventProps } from './annotation-edit'
import type { AutoPk } from '../../../storage/types'
import { ImageSupportInterface } from '../../../image-support/types'
import { RGBAobjectToString } from '../../../common-ui/components/highlightColorPicker/utils'
import CreationInfo, {
    CreationInfoProps,
} from '../../../common-ui/components/creation-info'
import { getViewportBreakpoint } from '../../../common-ui/styles/utils'
import { ViewportBreakpoint } from '../../../common-ui/styles/types'

export interface EditProps extends AnnotationEditEventProps {
    setAnnotationEditing: (isEditing: boolean) => void
    setAnnotationHovering: (isHovering: boolean) => React.MouseEventHandler
    setAnnotationDeleting: (isDeleting: boolean) => React.MouseEventHandler
    onDeleteConfim: () => void
    isDeleting: boolean
    isHovering: boolean
    isEditing: boolean
    isOwner: boolean
}

export interface AnnotationBoxProps {
    annotation: Pick<
        SharedAnnotation,
        'body' | 'comment' | 'createdWhen' | 'selector' | 'color'
    >
    active?: boolean
    creatorInfo?: CreationInfoProps['creatorInfo']
    editProps?: EditProps
    hasReplies?: boolean
    areRepliesExpanded?: boolean
    renderCreationInfo?: (props: { children: ReactNode }) => ReactNode
    onToggleReplies?(): void
    hasThreadLoadLoadState: UITaskState
    variant?: 'new-item' | 'dark-mode'
    isHighlighted?: boolean
    contextLocation?: 'in-page' | 'webUI' | 'dashboard'
    getYoutubePlayer?(): YoutubePlayer
    onRootRef?(event: { element: HTMLElement }): void
    originalUrl?: string
    onClick?: React.MouseEventHandler
    viewportBreakpoint: ViewportBreakpoint
    conversation: any
    annotationId: AutoPk
    pageEntry?: SharedListEntry
    currentSpaceId?: string
    imageSupport: ImageSupportInterface
    getRootElement: () => HTMLElement
    openImageInPreview: (imageSource: string) => Promise<void>
}

const getBaseUrl = () => {
    if (process.env.NODE_ENV === 'production') {
        return `https://memex.social`
    }
    if (process.env.USE_FIREBASE_EMULATOR === 'true') {
        return 'http://localhost:3000'
    }
    return `https://staging.memex.social`
}

export default function AnnotationBox(props: AnnotationBoxProps) {
    const [copyState, setCopyState] = useState<'idle' | 'copied'>('idle')
    const { annotation } = props

    const actions: ItemBoxBottomAction[] = []

    const isChrome = navigator.userAgent.indexOf('Chrome') != -1

    const currentURL = new URL(window.location.href)
    const currentURLQuery = currentURL.searchParams.get('annotationId')

    const copyAnnotationLink = () => {
        const baseUrl = getBaseUrl()
        const annotationUrl = `${baseUrl}/c/${props.currentSpaceId}/p/${props.pageEntry?.reference.id}/a/${props.annotationId}`

        navigator.clipboard.writeText(annotationUrl).then(() => {
            setCopyState('copied')
            setTimeout(() => setCopyState('idle'), 2000) // Reset after 2 seconds
        })
    }

    /* @ts-ignore */
    if (currentURLQuery === annotation.reference.id) {
        if (props.conversation.hasThreadLoadLoadState === 'success') {
            if (
                props.conversation?.thread &&
                props.conversation.replies.length === 0 &&
                props.conversation.loadState === 'pristine' &&
                props.conversation.expanded === false
            ) {
                /* @ts-ignore */
                props.onToggleReplies()
            }
        }
    }

    /* @ts-ignore */
    const isBrave =
        /* @ts-ignore */
        (navigator.brave && navigator.brave.isBrave()) || false

    const isReader =
        (window.location.href.includes('/p/') &&
            window.location.href.includes('memex.social/c/')) ||
        window.location.href.includes('localhost')

    if (isChrome && !isBrave && !isReader) {
        actions.push({
            key: 'copy-annotation-link-1',
            onClick: copyAnnotationLink,
            tooltipText: copyState === 'copied' ? 'Copied!' : 'Copy link',
            imageColor: 'prime1',
            ButtonText: copyState === 'copied' ? 'Copied!' : 'Copy Link',
            image: 'copy',
        })
        actions.push({
            key: 'replies-btn',
            onClick: props.onToggleReplies,
            tooltipText: props.hasReplies ? 'Show Replies' : 'Add Reply',
            imageColor: 'prime1',
            ButtonText: 'Replies',
            image: props.hasReplies ? 'commentFull' : 'commentAdd',
        })
    }

    if (props.pageEntry && !props.editProps?.isEditing) {
        actions.push({
            key: 'copy-annotation-link-2',
            onClick: copyAnnotationLink,
            tooltipText: copyState === 'copied' ? 'Copied!' : 'Copy link',
            imageColor: 'prime1',
            ButtonText: copyState === 'copied' ? 'Copied!' : 'Copy Link',
            image: 'copy',
        })
        if (props.editProps?.isOwner) {
            actions.push({
                key: 'edit-btn',
                onClick: () => props.editProps.setAnnotationEditing(true),
                tooltipText:
                    props.annotation?.comment?.length > 0
                        ? 'Edit Note'
                        : 'Add Note',
                imageColor: 'prime1',
                ButtonText: 'Edit Note',
                image: 'edit',
            })
        }
    }

    if (props.editProps?.isEditing) {
        actions.push(
            {
                key: 'cancel-edit-btn',
                onClick: props.editProps.onEditCancel,
                tooltipText: 'Cancel changes',
                imageColor: 'prime1',
                image: 'removeX',
            },
            {
                key: 'save-edit-btn',
                onClick: () =>
                    props.editProps.onEditConfirm(false)(true, false),
                tooltipText: 'Save changes',
                imageColor: 'prime1',
                image: 'check',
            },
        )
    } else if (props.editProps?.isDeleting) {
        actions.push(
            {
                key: 'cancel-delete-btn',
                onClick: props.editProps.setAnnotationDeleting(false),
                tooltipText: 'Cancel delete',
                imageColor: 'prime1',
                image: 'removeX',
            },
            {
                key: 'confirm-delete-btn',
                onClick: props.editProps.onDeleteConfim,
                tooltipText: 'Confirm delete',
                imageColor: 'prime1',
                image: 'check',
            },
        )
    } else if (props.hasThreadLoadLoadState === 'running') {
        actions.push({
            key: 'copy-annotation-link',
            onClick: copyAnnotationLink,
            tooltipText: copyState === 'copied' ? 'Copied!' : 'Copy link',
            imageColor: 'prime1',
            ButtonText: copyState === 'copied' ? 'Copied!' : 'Copy Link',
            image: 'copy',
        })
        actions.push({
            key: 'thread-loading-spinner',
            node: (
                <LoadingContainer>
                    <LoadingIndicator size={16} />
                </LoadingContainer>
            ),
        })
    } else if (props.hasThreadLoadLoadState === 'success') {
        if (props.editProps?.isOwner) {
            actions.push({
                key: 'delete-btn',
                onClick: props.editProps.setAnnotationDeleting(true),
                tooltipText: 'Delete Note',
                image: 'trash',
            })
        }
        actions.push({
            key: 'replies-btn',
            onClick: props.onToggleReplies,
            tooltipText: props.hasReplies ? 'Show Replies' : 'Add Reply',
            imageColor: 'prime1',
            ButtonText: props.hasReplies ? 'Replies' : 'Reply',
            image: props.hasReplies ? 'commentFull' : 'commentAdd',
        })
    }
    let isScreenshotAnnotation = false
    if (annotation.selector) {
        isScreenshotAnnotation =
            JSON.parse(annotation.selector).dimensions != null
    }

    const screenSmall =
        props.viewportBreakpoint === 'mobile' ||
        props.viewportBreakpoint === 'small'

    return (
        <ItemBox
            onMouseOver={
                props.editProps && props.editProps?.setAnnotationHovering(true)
            }
            onMouseLeave={
                props.editProps && props.editProps?.setAnnotationHovering(false)
            }
            variant={props.variant}
            highlight={props.isHighlighted}
            hoverState={props.editProps?.isHovering}
        >
            {annotation.createdWhen && (
                <CreationInfoBox>
                    <CreationInfo
                        createdWhen={annotation.createdWhen}
                        creatorInfo={props.creatorInfo}
                        width={'100%'}
                    />
                </CreationInfoBox>
            )}
            <StyledAnnotationBox
                ref={
                    props.onRootRef &&
                    ((element) => {
                        props.onRootRef({ element })
                    })
                }
            >
                <AnnotationTopBox>
                    {annotation.body && (
                        <HighlightBox onClick={props.onClick}>
                            {!isScreenshotAnnotation && (
                                <HighlightBar
                                    color={
                                        annotation.color &&
                                        RGBAobjectToString(
                                            JSON.parse(
                                                annotation.color as string,
                                            )[0],
                                        )
                                    }
                                />
                            )}
                            <HighlightContainer
                                isScreenshotAnnotation={isScreenshotAnnotation}
                            >
                                {annotation.color &&
                                    JSON.parse(annotation.color as string)[1] !=
                                        null && (
                                        <HighlightLabelPill
                                            color={
                                                annotation.color &&
                                                RGBAobjectToString(
                                                    JSON.parse(
                                                        annotation.color as string,
                                                    )[0],
                                                )
                                            }
                                        >
                                            {
                                                JSON.parse(
                                                    annotation.color as string,
                                                )[1]
                                            }
                                        </HighlightLabelPill>
                                    )}
                                <MarkdownBox
                                    isHighlight
                                    isScreenshotAnnotation={
                                        isScreenshotAnnotation
                                    }
                                >
                                    {annotation.body}
                                </MarkdownBox>
                            </HighlightContainer>
                        </HighlightBox>
                    )}

                    <AnnotationEdit
                        rows={2}
                        comment={props.annotation.comment}
                        onEditCancel={props.editProps.onEditCancel}
                        onEditConfirm={props.editProps.onEditConfirm}
                        onCommentChange={props.editProps.onCommentChange}
                        getYoutubePlayer={props.getYoutubePlayer}
                        imageSupport={props.imageSupport}
                        getRootElement={props.getRootElement}
                        isEditMode={props.editProps?.isEditing}
                        setEditing={() =>
                            props.editProps.setAnnotationEditing(true)
                        }
                        key={props.annotationId}
                        readOnly={!props.editProps?.isOwner}
                        contextLocation={props.contextLocation}
                        openImageInPreview={props.openImageInPreview}
                    />
                    {props.editProps &&
                        !props.editProps.isEditing &&
                        props.editProps.isHovering &&
                        props.editProps.isOwner && (
                            <EditAnnotationBtn
                                onClick={() =>
                                    props.editProps.setAnnotationEditing(true)
                                }
                            >
                                <Icon
                                    onClick={null}
                                    icon={'edit'}
                                    heightAndWidth={'18px'}
                                    borderColor={'greyScale3'}
                                    background={'greyScale1'}
                                />
                            </EditAnnotationBtn>
                        )}
                </AnnotationTopBox>
                <FooterBar
                    cardHoverstate={props.editProps?.isHovering}
                    isEditing={props.editProps?.isEditing}
                    isSmallScreen={screenSmall}
                >
                    <ItemBoxBottom
                        actions={actions}
                        renderCreationInfo={props.renderCreationInfo}
                        creationInfo={{
                            createdWhen: annotation.createdWhen,
                            creatorInfo: props.creatorInfo,
                        }}
                        variant={'dark-mode'}
                        getRootElement={props.getRootElement}
                    />
                </FooterBar>
            </StyledAnnotationBox>
        </ItemBox>
    )
}

const StyledAnnotationBox = styled.div`
    font-family: ${(props) => props.theme.fonts.primary};
    cursor: ${(props) => (props.onClick ? 'pointer' : 'default')};
    position: relative;
    padding-bottom: 10px;
`

const FooterBar = styled.div<{
    cardHoverstate: boolean
    isEditing: boolean
    isSmallScreen: boolean
}>`
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 5px;
    width: 100%;
    box-sizing: border-box;
    position: absolute;
    bottom: 0;
    display: none;
    border-radius: 0 0 12px 12px;

    ${(props) =>
        props.cardHoverstate &&
        css`
            display: flex;
            background-color: ${(props) => props.theme.colors.black}80;
            backdrop-filter: blur(10px);
        `}
    ${(props) =>
        (props.isEditing || props.isSmallScreen) &&
        css`
            position: relative;
            margin-top: 10px;
            margin-bottom: -10px;
        `}
`

const MarkdownBox = styled(Markdown)<{
    isScreenshotAnnotation: boolean
}>`
    flex: 1;
    margin-left: 20px;

    ${(props) =>
        props.isScreenshotAnnotation &&
        css`
            margin-left: 0px;
        `}
`

const HighlightContainer = styled.div<{
    isScreenshotAnnotation: boolean
}>`
    margin-left: 20px;
    flex: 1;

    width: 100%;

    ${(props) =>
        props.isScreenshotAnnotation &&
        css`
            margin-left: 0px;
        `}
`

const HighlightBox = styled.div`
    margin-bottom: 8px;
    display: flex;
    align-items: center;
    padding: 15px 15px 15px 15px;
    width: 100%;
    position: relative;
    height: fit-content;
`

const HighlightBar = styled.div<{ color: string }>`
    background-color: ${(props) =>
        props.color ? props.color : props.theme.colors.prime1};
    margin-right: 10px;
    border-radius: 2px;
    width: 4px;
    top: 0px;
    height: calc(100% - 30px);
    position: absolute;
    margin: 15px 0px 15px 0;
    align-self: center;
    max-height: 100%;
`

/* prettier-ignore */
const AnnotationComment = styled.div<{variant: 'new-item' | 'dark-mode', hasHighlight}>`
    font-size: 14px;
    color: ${(props) => props.theme.colors.white};
    padding: 15px 20px;

    ${(props) =>
        props.hasHighlight &&
        css`
            padding: 0px 20px 15px 20px;
        `}

    & *:first-child {
        margin-top: 0;
    }

    & *:last-child {
        margin-bottom: 0;
    }

    & * {
        word-break: break-word;
    }
`

const AnnotationTopBox = styled.div`
    display: flex;
    flex-direction: column;
`

const LoadingContainer = styled.div`
    position: absolute;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    width: 30px;
    display: flex;
    align-items: center;
    justify-content: center;
`

const OpenAnnotationButton = styled.a<{}>`
    padding: 2px 6px 2px 3px;
    letter-spacing: 0.8px;
    text-decoration: none;
    display: flex;
    grid-gap: 5px;
    align-items: center;
    border-radius: 6px;
    font-size: 14px;

    ${(props) => css`
        color: ${(props) => props.theme.colors.white};
        background: 'transparent';
        border: 1px solid transparent;

        &:hover {
            color: ${(props) => props.theme.colors.white};
            border: 1px solid ${(props) => props.theme.colors.greyScale2};
        }
    `}
`

const EditAnnotationBtn = styled.div`
    position: absolute;
    cursor: pointer;
    right: 10px;
    top: 10px;
    background: transparent;
`

const HighlightLabelPill = styled.div<{ color: string }>`
    display: flex;
    align-items: center;
    background: ${(props) => props.color};
    padding: 2px 8px;
    align-items: center;
    justify-content: center;
    margin-bottom: 10px;
    width: fit-content;
    border-radius: 50px;
    font-size: 13px;
    color: ${(props) => props.theme.colors.black};
`
const CreationInfoBox = styled.div`
    padding: 15px 15px 0px 15px;
    width: 100%;
`
