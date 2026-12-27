import React from 'react'
import styled, { css } from 'styled-components'
import Margin from '../../../common-ui/components/Margin'

import { UITaskState } from '../../../main-ui/types'
import LoadingIndicator from '../../../common-ui/components/loading-indicator'
import ErrorBox from '../../../common-ui/components/error-box'
import type {
    SharedAnnotationReference,
    SharedListEntry,
} from '../../../content-sharing/types'
import AnnotationBox, { EditProps } from './annotation-box'
import type {
    AnnotationConversationStates,
    AnnotationConversationState,
    NewReplyState,
    AnnotationConversationReply,
} from '../types'
import type { User, UserReference } from '../../../web-interface/types/users'
import AnnotationReply, { AnnotationReplyProps } from './annotation-reply'
import NewReply, { NewReplyEventHandlers } from './new-reply'
import type { SharedAnnotationInPage } from './types'
import { ConversationReplyReference } from '../../types'
import { YoutubePlayer } from '../../../services/youtube/types'
import { ImageSupportInterface } from '../../../image-support/types'
import { CreationInfoProps } from '../../../common-ui/components/creation-info'
import { ViewportBreakpoint } from '../../../common-ui/styles/types'

const AnnotationContainer = styled(Margin)<{ hideThreadBar?: boolean }>`
    display: flex;
    flex-direction: column;
    justify-content: center;
    grid-gap: 5px;
`

const ReplyContainer = styled.div<{ annotations?; highlight?: boolean }>`
    padding-top: 10px;
    border-left: 3px solid ${(props) => props.theme.colors.greyScale4};
    padding-left: 10px;
    width: 100%;

    ${(props) =>
        props.highlight &&
        css`
            outline: 1px solid ${(props) => props.theme.colors.prime1};
        `}

    ${(props) =>
        props.annotations &&
        css`
            padding-bottom: 5px;
        `}
`
const ReplyEditorContainer = styled.div`
    padding-top: 10px;
    border-left: 3px solid ${(props) => props.theme.colors.greyScale4};
    padding-left: 10px;
    width: 100%;
`

const AnnotationList = styled.div<{ hideThreadBar?: boolean }>`
    min-height: 80px;
    display: flex;
    align-items: flex-start;
    width: 100%;
    flex-direction: column;
    border-left: 3px solid ${(props) => props.theme.colors.greyScale4};
    padding-left: 10px;
    grid-gap: 5px;

    > div {
        width: fill-available;
    }

    ${(props) =>
        props.hideThreadBar &&
        css`
            border-left: none;
            padding-left: 0px;
        `}
`

const CenteredContent = styled.div`
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    width: 100%;
    height: 100%;
`

const LoadingBox = styled.div`
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    width: 100%;
    height: 100px;
`

const AnnotationContainerBox = styled.div`
    display: flex;
    flex-direction: column;
    width: 100%;
`

const ConversationContainer = styled(Margin)`
    display: flex;
    flex-direction: column;
    padding-left: 15px;
    z-index: 1;
    position: relative;
`

export type NewAnnotationReplyEventHandlers = {
    [name in keyof NewReplyEventHandlers]: (
        annotationReference: SharedAnnotationReference,
    ) => NewReplyEventHandlers[name]
}

export interface SharedProps {
    users: { [id: string]: CreationInfoProps['creatorInfo'] }
    hideNewReplyIfNotEditing?: boolean
    getReplyCreator?: (
        annotationReference: SharedAnnotationReference,
        replyReference: ConversationReplyReference,
    ) => Pick<User, 'displayName'> | null | undefined
    renderBeforeReplies?: (
        annotationReference: SharedAnnotationReference,
    ) => React.ReactNode
    renderReply?: (
        props: {
            annotationReference: SharedAnnotationReference
            replyReference: ConversationReplyReference
            replyData: AnnotationConversationReply
            variant: 'dark-mode'
            editProps?: EditProps
        } & AnnotationReplyProps,
    ) => React.ReactNode
    renderCreationInfo?: (
        userReference: UserReference,
    ) => (props: { children: React.ReactNode }) => React.ReactNode

    renderReplyBox?: (props: {
        annotationReference: SharedAnnotationReference
        replyReference: ConversationReplyReference
        children: React.ReactNode
    }) => React.ReactNode
    variant?: 'new-item' | 'dark-mode'
    hideThreadBar?: boolean
    getReplyEditProps?: (
        replyReference: ConversationReplyReference,
        annotationReference: SharedAnnotationReference,
    ) => EditProps
    imageSupport: ImageSupportInterface
    getRootElement: () => HTMLElement
    openImageInPreview: (imageSource: string) => Promise<void>
}

export interface AnnotationsInPageProps extends SharedProps {
    loadState: UITaskState
    newPageReply?: NewReplyState
    newPageReplyEventHandlers: NewReplyEventHandlers
    newAnnotationReplyEventHandlers?: NewAnnotationReplyEventHandlers
    annotations?: Array<SharedAnnotationInPage | null> | null
    annotationConversations?: AnnotationConversationStates | null
    getYoutubePlayer?(): YoutubePlayer
    openImageInPreview: (imageSource: string) => Promise<void>

    shouldHighlightAnnotation?(annotation: SharedAnnotationInPage): boolean
    shouldHighlightReply?(
        annotation: SharedAnnotationInPage,
        replyData: AnnotationConversationReply,
    ): boolean

    onAnnotationClick?(
        annotationReference: SharedAnnotationReference,
    ): React.MouseEventHandler
    onToggleReplies?(event: {
        annotationReference: SharedAnnotationReference
    }): void
    getAnnotationConversation?: (
        annotationReference: SharedAnnotationReference,
    ) => AnnotationConversationState | null
    getAnnotationCreator: (
        annotationReference: SharedAnnotationReference,
    ) => Pick<User, 'displayName'> | null | undefined
    getAnnotationCreatorRef: (
        annotationReference: SharedAnnotationReference,
    ) => UserReference | null | undefined
    getAnnotationEditProps?: (
        annotationReference: SharedAnnotationReference,
    ) => EditProps
    contextLocation?: 'in-page' | 'webUI' | 'dashboard'

    onAnnotationBoxRootRef?(event: {
        annotation: SharedAnnotationInPage
        element: HTMLElement
    }): void
    onReplyRootRef?(event: {
        annotation: SharedAnnotationInPage
        reply: AnnotationConversationReply
        element: HTMLElement
    }): void
    originalUrl?: string
    hideThreadBar?: boolean
    pageEntry?: SharedListEntry
    currentSpaceId?: string
    currentNoteId?: string
    viewportBreakpoint: ViewportBreakpoint
}

export default function AnnotationsInPage(props: AnnotationsInPageProps) {
    if (props.loadState === 'pristine' || props.loadState === 'running') {
        return (
            <AnnotationContainer
                hideThreadBar={props.hideThreadBar}
                bottom="large"
            >
                <AnnotationList hideThreadBar={props.hideThreadBar}>
                    <LoadingBox>
                        <LoadingIndicator size={30} />
                    </LoadingBox>
                </AnnotationList>
            </AnnotationContainer>
        )
    }

    if (props.loadState === 'error') {
        return (
            <AnnotationContainer hideThreadBar={props.hideThreadBar}>
                <CenteredContent>
                    <Margin bottom={'medium'}>
                        <ErrorBox>
                            Error loading page notes. <br /> Reload page to
                            retry.
                        </ErrorBox>
                    </Margin>
                </CenteredContent>
            </AnnotationContainer>
        )
    }

    const renderAnnotationWithReplies = (
        annotation: SharedAnnotationInPage,
        i: number,
    ) => {
        const { newAnnotationReplyEventHandlers: replyHandlers } = props
        const conversation =
            props.getAnnotationConversation?.(annotation.reference) ??
            props.annotationConversations?.[annotation.linkId]
        const annotationCreator = props.getAnnotationCreator(
            annotation.reference,
        )
        const annotationCreatorRef = props.getAnnotationCreatorRef(
            annotation.reference,
        )

        const newReplyEventHandlers =
            replyHandlers == null
                ? null
                : {
                      onNewReplyInitiate: replyHandlers.onNewReplyInitiate?.(
                          annotation.reference,
                      ),
                      onNewReplyConfirm: replyHandlers.onNewReplyConfirm?.(
                          annotation.reference,
                      ),
                      onNewReplyCancel: replyHandlers.onNewReplyCancel?.(
                          annotation.reference,
                      ),
                      onNewReplyEdit: replyHandlers.onNewReplyEdit?.(
                          annotation.reference,
                      ),
                  }

        return (
            <AnnotationMargin
                id={annotation.reference.id}
                key={annotation.linkId}
                left={!props.hideThreadBar && 'small'}
                top={!props.hideThreadBar && 'small'}
                zIndex={100000 - i}
            >
                <AnnotationContainerBox>
                    <AnnotationBox
                        imageSupport={props.imageSupport}
                        pageEntry={props.pageEntry}
                        currentSpaceId={props.currentSpaceId}
                        annotationId={annotation.reference.id}
                        onClick={props.onAnnotationClick?.(
                            annotation.reference,
                        )}
                        viewportBreakpoint={props.viewportBreakpoint}
                        originalUrl={props.originalUrl}
                        contextLocation={props.contextLocation}
                        annotation={annotation}
                        creatorInfo={props.users[annotationCreatorRef.id]}
                        editProps={props.getAnnotationEditProps?.(
                            annotation.reference,
                        )}
                        hasReplies={
                            conversation?.replies?.length > 0 ||
                            !!conversation?.thread ||
                            annotation.hasThread
                        }
                        hasThreadLoadLoadState={
                            conversation?.hasThreadLoadLoadState
                        }
                        onToggleReplies={
                            props.onToggleReplies &&
                            (() => {
                                props.onToggleReplies({
                                    annotationReference: annotation.reference,
                                })
                            })
                        }
                        openImageInPreview={props.openImageInPreview}
                        renderCreationInfo={props.renderCreationInfo?.(
                            annotationCreatorRef,
                        )}
                        variant={props.variant}
                        isHighlighted={
                            props?.shouldHighlightAnnotation?.(annotation) ||
                            props.currentNoteId === annotation.reference.id
                        }
                        getYoutubePlayer={props.getYoutubePlayer}
                        onRootRef={
                            props.onAnnotationBoxRootRef &&
                            ((event) => {
                                props.onAnnotationBoxRootRef({
                                    ...event,
                                    annotation,
                                })
                            })
                        }
                        conversation={conversation}
                        getRootElement={props.getRootElement}
                    />
                    {props.onToggleReplies != null && (
                        <ConversationReplies
                            {...props}
                            annotation={annotation}
                            conversation={conversation}
                            openImageInPreview={props.openImageInPreview}
                            newReplyEventHandlers={newReplyEventHandlers}
                            hasReplies={
                                !!conversation?.thread || annotation.hasThread
                            }
                            variant={props.variant}
                            contextLocation={props.contextLocation}
                            shouldHighlight={
                                props.shouldHighlightReply &&
                                ((reply) => {
                                    return props.shouldHighlightReply(
                                        annotation,
                                        reply,
                                    )
                                })
                            }
                            getYoutubePlayer={props.getYoutubePlayer}
                            onReplyRootRef={
                                props.onReplyRootRef &&
                                ((event) => {
                                    props.onReplyRootRef({
                                        ...event,
                                        annotation,
                                    })
                                })
                            }
                        />
                    )}
                </AnnotationContainerBox>
            </AnnotationMargin>
        )
    }

    return (
        <>
            <AnnotationContainer
                hideThreadBar={props.hideThreadBar}
                bottom={'largest'}
            >
                {props.newPageReply && (
                    <ReplyContainer annotations={props.annotations}>
                        <NewReply
                            {...props.newPageReplyEventHandlers}
                            getYoutubePlayer={props.getYoutubePlayer}
                            placeholder="Add a note to this page"
                            newReply={props.newPageReply}
                            imageSupport={props.imageSupport}
                            getRootElement={props.getRootElement}
                            openImageInPreview={props.openImageInPreview}
                        />
                    </ReplyContainer>
                )}
                {props.annotations && props.annotations.length > 0 && (
                    <AnnotationList hideThreadBar={props.hideThreadBar}>
                        {props.annotations.map(
                            (annotation, i) =>
                                annotation &&
                                renderAnnotationWithReplies(annotation, i),
                        )}
                    </AnnotationList>
                )}
            </AnnotationContainer>
        </>
    )
}

export function ConversationReplies({
    annotation,
    conversation,
    hasReplies,
    newReplyEventHandlers,
    variant,
    getYoutubePlayer,
    contextLocation,
    shouldHighlight,
    imageSupport,
    openImageInPreview,
    ...props
}: {
    annotation: SharedAnnotationInPage
    conversation?: AnnotationConversationState
    hasReplies?: boolean
    newReplyEventHandlers?: NewReplyEventHandlers
    variant?: 'new-item' | 'dark-mode'
    getYoutubePlayer?(): YoutubePlayer
    contextLocation?: string
    shouldHighlight?(reply: AnnotationConversationReply): boolean | any
    onReplyRootRef?(event: {
        reply: AnnotationConversationReply
        element: HTMLElement
    }): void
    imageSupport: ImageSupportInterface
    openImageInPreview: (imageSource: string) => Promise<void>
} & SharedProps) {
    const renderReply =
        props.renderReply ??
        ((props) => (
            <AnnotationReply
                getYoutubePlayer={getYoutubePlayer}
                variant={variant}
                contextLocation={contextLocation}
                highlight={shouldHighlight?.(props.replyData)}
                {...props}
            />
        ))

    if (!conversation?.expanded) {
        return null
    }

    if (conversation?.loadState === 'running' && hasReplies) {
        return (
            <ConversationContainer>
                <ReplyMargin zIndex={1} left="medium">
                    <ReplyContainer>
                        <LoadingBox>
                            <LoadingIndicator size={30} />
                        </LoadingBox>
                    </ReplyContainer>
                </ReplyMargin>
            </ConversationContainer>
        )
    }

    return (
        <ConversationContainer
            bottom={conversation?.expanded ? '15px' : '0px'}
            left={'medium'}
        >
            {/* {props.renderBeforeReplies && (
                <Margin>
                    <ReplyContainer>
                        {props.renderBeforeReplies(annotation.reference)}
                    </ReplyContainer>
                </Margin>
            )} */}
            {conversation.replies?.map?.((replyData, i) => {
                const renderedReply = renderReply({
                    ...replyData,
                    replyData,
                    editProps: props.getReplyEditProps?.(
                        replyData.reference,
                        annotation.reference,
                    ),
                    annotationReference: annotation.reference,
                    replyReference: replyData.reference,
                    creatorInfo: props.users[replyData.userReference?.id] ?? {
                        displayName:
                            replyData.user?.displayName ?? 'No name set',
                    },
                    renderCreationInfo: props.renderCreationInfo?.(
                        replyData.userReference ?? null,
                    ),
                    variant: 'dark-mode',
                    renderItemBox:
                        props.renderReplyBox &&
                        ((boxProps) =>
                            props.renderReplyBox?.({
                                annotationReference: annotation.reference,
                                replyReference: replyData.reference,
                                ...boxProps,
                            })),
                    imageSupport: imageSupport,
                    getRootElement: props.getRootElement,
                    openImageInPreview: openImageInPreview,
                })

                if (!renderedReply) {
                    return null
                }
                return (
                    <ReplyMargin
                        zIndex={10000 - i}
                        key={replyData.reference.id}
                    >
                        <ReplyContainer
                            ref={
                                props.onReplyRootRef &&
                                ((element) => {
                                    props.onReplyRootRef({
                                        element,
                                        reply: replyData,
                                    })
                                })
                            }
                        >
                            {renderedReply}
                        </ReplyContainer>
                    </ReplyMargin>
                )
            })}
            {newReplyEventHandlers != null &&
                (conversation.newReply.editing ||
                    !props.hideNewReplyIfNotEditing) && (
                    <ReplyMargin zIndex={2}>
                        <ReplyEditorContainer>
                            <NewReply
                                {...newReplyEventHandlers}
                                getYoutubePlayer={getYoutubePlayer}
                                placeholder="Add a new reply"
                                newReply={conversation.newReply}
                                imageSupport={imageSupport}
                                getRootElement={props.getRootElement}
                                openImageInPreview={openImageInPreview}
                            />
                        </ReplyEditorContainer>
                    </ReplyMargin>
                )}
        </ConversationContainer>
    )
}

const ReplyMargin = styled(Margin)<{ zIndex: number }>`
    width: 100%;
    z-index: ${(props) => props.zIndex};
`

const AnnotationMargin = styled(Margin)`
    &:first-child {
        margin-top: 10px;
    }
`
