import React from 'react'
import styled, { css } from 'styled-components'
import { UIElement } from '../../classes'
import { UIElementServices } from '../../../services/types'
import { getViewportBreakpoint } from '../../../common-ui/styles/utils'
import { ViewportBreakpoint } from '../../../common-ui/styles/types'
import Icon from '../../../common-ui/components/icon'

const StyledOverlayContainer = styled.div`
    position: fixed;
    top: 0;
    left: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
    backdrop-filter: blur(30px);
    z-index: 2147483647;
    cursor: pointer;
    background: ${(props) => props.theme.colors.black}60;
`

const CloseIconContainer = styled.div`
    position: absolute;
    top: 20px;
    right: 20px;
    z-index: 1000;
`

const OverlayContent = styled.div<{
    viewportBreakpoint: ViewportBreakpoint
    transparent?: boolean
}>`
    background-color: ${(props) => props.theme.colors.greyScale1};
    border: 1px solid ${(props) => props.theme.colors.greyScale3};
    max-width: 90%;
    top: 50%;
    border-radius: 20px;
    overflow-y: scroll;
    max-height: 90%;
    height: max-content;
    cursor: default;
    display: flex;
    justify-content: center;

    &::-webkit-scrollbar {
        display: none;
    }

    box-shadow: 0px 20px 48px 0px rgba(0, 0, 0, 0.15),
        0px 14px 32px 17px rgba(0, 0, 0, 0.2),
        0px 20px 24px -16px rgba(0, 0, 0, 0.3);

    scrollbar-width: none;

    ${(props) =>
        props.viewportBreakpoint === 'mobile' &&
        css`
            width: 100%;
            height: 100%;
            max-height: 100%;
            max-width: 100%;
            align-items: center;
            overflow: hidden;
        `}
    ${(props) =>
        props.transparent &&
        css`
            box-shadow: none;
            border: 1px solid ${(props) => props.theme.colors.prime1}60;
            max-width: 100%;
            max-height: 100%;
            top: 0%;
            background-color: transparent;
        `}
`

interface OverlayContainerProps {
    services: UIElementServices<'overlay'>
    transparent?: boolean
}
export class OverlayContainer extends UIElement<
    OverlayContainerProps,
    { content: any; transparent: boolean }
> {
    styleModule = 'Overlay'

    private rootElement?: HTMLElement | null
    private closeButton?: HTMLElement | null
    private overlaysById: { [id: number]: any } = {}
    private overlayStack: number[] = []

    constructor(props: OverlayContainerProps) {
        super(props)

        this.state = { content: null, transparent: false }
        this.props.services.overlay.events.on(
            'contentUpdated',
            this.handleOverlayContentUpdate,
        )
    }

    get viewportBreakpoint(): ViewportBreakpoint {
        return getViewportBreakpoint(this.getViewportWidth())
    }

    handleOverlayContentUpdate = (event: {
        id: number
        content: React.ReactNode
        transparent?: boolean
    }) => {
        if (event.content) {
            const isNew = !this.overlaysById[event.id]
            this.overlaysById[event.id] = event.content
            if (isNew) {
                this.overlayStack.push(event.id)
            }
        } else {
            this.overlayStack.splice(
                this.overlayStack.findIndex((elem) => elem === event.id),
                1,
            )
            delete this.overlaysById[event.id]
        }
        this.setState({
            content: this.overlayStack.length
                ? this.overlaysById[this.overlayStack.slice(-1)[0]]
                : null,
            transparent: event.transparent,
        })
    }

    handleContainerClick: React.MouseEventHandler = (event) => {
        const isDirectContainerClick = event.target === this.rootElement
        const isCloseButtonClick = event.target === this.closeButton
        if (isDirectContainerClick || isCloseButtonClick) {
            this.props.services.overlay.events.emit('closeRequest', {
                id: this.overlayStack[this.overlayStack.length - 1],
            })
        }
    }

    render() {
        if (!this.state.content) {
            return null
        }

        return (
            <StyledOverlayContainer
                ref={(element) => {
                    this.rootElement = element
                }}
                onClick={this.handleContainerClick}
            >
                <OverlayContent
                    viewportBreakpoint={this.viewportBreakpoint}
                    onClick={(event) => {
                        event.stopPropagation()
                    }}
                    transparent={this.state.transparent}
                >
                    {this.viewportBreakpoint === 'mobile' && (
                        <CloseIconContainer
                            ref={(element) => {
                                this.closeButton = element
                            }}
                            onClick={() => {
                                this.props.services.overlay.events.emit(
                                    'closeRequest',
                                    {
                                        id: this.overlayStack[
                                            this.overlayStack.length - 1
                                        ],
                                    },
                                )
                            }}
                        >
                            <Icon icon="removeX" heightAndWidth="16px" />
                        </CloseIconContainer>
                    )}
                    {this.state.content}
                </OverlayContent>
            </StyledOverlayContainer>
        )
    }
}
