import React from 'react'
import styled, { css } from 'styled-components'
import { TOOLTIP_CONTAINER_ID } from '../../in-page-ui/tooltip/constants'

export interface Props {
    onClickAway: () => void
    ignoreClickOnElement?: HTMLElement
    referenceElement?: any
    passthroughClick?: boolean
    targetElementRef?: HTMLElement
    allowDefaultClickOutside?: boolean
    instaClose?: boolean
    getDocument: () => Document
    blockedBackground?: boolean
    blockedBackgroundTransparent?: boolean
    centeredElement?: boolean
    clickThrough?: boolean
}

/**
 * This acts as a bit of a simpler alternative to `react-onclickoutside`.
 * Often we face issues getting that lib to work, or we've used it too many times
 * for related components that it conflicts, so this can be used as an alternative.
 *
 * NOTE: Does NOT work in the Shadow DOM :( as `ReactDOM.findDOMNode` doesn't work there
 */
export class ClickAway extends React.Component<React.PropsWithChildren<Props>> {
    static defaultProps: Pick<Props, 'getDocument'> = {
        getDocument: () => document,
    }

    rootNode?: ShadowRoot | Document
    thisNode?: HTMLElement

    options = {
        capture: true,
    }

    options2 = {
        capture: true,
        once: true,
    }

    componentDidMount(): void {
        this.rootNode?.addEventListener?.(
            this.props.instaClose ? 'mousedown' : 'click',
            this.handleClick,
            this.options,
        )
        const _document = this.props.getDocument()
        _document.addEventListener?.(
            'keydown',
            this.handleKeyPress,
            this.options2,
        )
        _document.addEventListener?.(
            this.props.instaClose ? 'mousedown' : 'click',
            this.handleOutsideShadowDomClick,
            this.options,
        )
        _document.addEventListener?.('mousedown', this.handleDrag, this.options)
    }

    componentWillUnmount(): void {
        this.listenerTearDown()
    }

    handleRef = (element: HTMLElement) => {
        this.thisNode = element
        this.rootNode = element?.getRootNode?.() as
            | Document
            | ShadowRoot
            | undefined
    }

    private handleDrag = (event) => {
        const _document = this.props.getDocument()
        _document.addEventListener('mousemove', this.hasMouseMoved)
        _document.addEventListener('mouseup', this.cancelMouseMoveTracking)
    }

    private cancelMouseMoveTracking = () => {
        const _document = this.props.getDocument()
        _document.removeEventListener('mousemove', this.hasMouseMoved)
        _document.removeEventListener('mouseup', this.cancelMouseMoveTracking)
    }

    private hasMouseMoved = (event) => {
        const _document = this.props.getDocument()
        if (event.movementX !== 0 || event.movementY !== 0) {
            this.handleOutsideShadowDomClick(event)
            _document.removeEventListener('mousemove', this.hasMouseMoved)
        }
    }

    private handleOutsideShadowDomClick = async (event) => {
        const _document = this.props.getDocument()

        // TODO: This code makes assumptions about the structure of the DOM, thus making this
        //  component very difficult to be re-used correctly. Should be made more general
        const sidebarContainer = _document.getElementById(
            'memex-sidebar-container',
        )
        const ribbonContainer = _document.getElementById(
            'memex-ribbon-container',
        )
        const tooltipContainer = _document.getElementById(TOOLTIP_CONTAINER_ID)

        if (sidebarContainer || ribbonContainer || tooltipContainer) {
            if (
                !event.composedPath().includes(sidebarContainer) &&
                !event.composedPath().includes(ribbonContainer) &&
                !event.composedPath().includes(tooltipContainer)
            ) {
                this.handleClick(event, true)
            } else {
                this.handleClick(event, false)
            }
        }
    }

    private handleKeyPress = async (event) => {
        if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            event.stopImmediatePropagation()
            return this.props.onClickAway()
        }
    }

    private handleClick = async (
        event,
        isOutsideShadowDomClick?,
        preventDefault?,
    ) => {
        const isHypothesisHighlight = event.target.classList.contains(
            'hypothesis-highlight',
        )

        if (this.props.clickThrough || isHypothesisHighlight) {
            return
        }

        const domNode = this.thisNode
        if (!domNode) {
            return
        }

        const clickAwayWrappers = this.rootNode.querySelectorAll(
            '.clickAwayWrapper',
        )
        const lastClickAwayWrapper =
            clickAwayWrappers[clickAwayWrappers.length - 1]
        if (this.thisNode !== lastClickAwayWrapper) {
            return
        }

        if (
            isOutsideShadowDomClick &&
            !event.composedPath().includes(this.thisNode)
        ) {
            event.preventDefault()
            event.stopPropagation()
            return this.props.onClickAway()
        }

        let otherButtonsClick = false

        // check if the click is on any primaryaction or icon button
        event.composedPath().forEach((element) => {
            if ((element as HTMLElement).nodeName === 'DIV') {
                if (
                    (element as HTMLElement).classList.contains(
                        'PrimaryAction',
                    ) ||
                    (element as HTMLElement).classList.contains('MemexIcons')
                ) {
                    otherButtonsClick = true
                }
            }
        })

        // check if click is on its own origin button, if so close modal
        const clickOnOriginalButton = event
            .composedPath()
            .includes(this.props.targetElementRef)

        const clickOnWrapper = event
            .composedPath()
            .some((element) =>
                (element as HTMLElement).classList?.contains(
                    'clickAwayWrapper',
                ),
            )

        if (clickOnWrapper && this.props.blockedBackground == null) {
            // If click is on "clickAwayWrapper" and "blockedBackground" is false, don't do anything
            return null
        }

        const directChildOfThisNode = this.thisNode?.firstElementChild

        if (
            event.composedPath().includes(this.thisNode) &&
            this.props.blockedBackground == null
        ) {
            return null
        } else if (event.composedPath().includes(directChildOfThisNode)) {
            return null
        } else {
            if (
                !this.props.passthroughClick &&
                !otherButtonsClick &&
                !this.props.allowDefaultClickOutside
            ) {
                event.preventDefault()
                event.stopPropagation()
            } else if (
                clickOnOriginalButton ||
                (clickOnOriginalButton && otherButtonsClick)
            ) {
                event.preventDefault()
                event.stopPropagation()
            }

            return this.props.onClickAway()
        }
    }

    listenerTearDown() {
        this.rootNode?.removeEventListener(
            'click',
            this.handleClick,
            this.options,
        )
        this.props
            .getDocument()
            .removeEventListener('keydown', this.handleKeyPress, this.options2)
        this.props
            .getDocument()
            .removeEventListener('mousedown', this.handleDrag, this.options)

        this.props
            .getDocument()
            .removeEventListener('mousemove', this.hasMouseMoved)
    }

    render() {
        return (
            <ClickAwayWrapper
                className={'clickAwayWrapper'}
                ref={this.handleRef}
                blockedBackground={this.props.blockedBackground}
                blockedBackgroundTransparent={
                    this.props.blockedBackgroundTransparent
                }
                centeredElement={this.props.centeredElement}
            >
                {this.props.children}
            </ClickAwayWrapper>
        )
    }
}

const ClickAwayWrapper = styled.div<{
    blockedBackground?: boolean
    blockedBackgroundTransparent?: boolean
    centeredElement?: boolean
}>`
    display: flex;
    ${(props) =>
        props.blockedBackground &&
        css`
            position: fixed;
            top: 0;
            left: 0;
            height: 100vh;
            width: 100vw;
            z-index: 999999999999;
            backdrop-filter: blur(3px);
        `}
    ${(props) =>
        props.blockedBackground &&
        css`
            backdrop-filter: unset;
        `}
    ${(props) =>
        props.centeredElement &&
        css`
            display: flex;
            justify-content: center;
            align-items: center;
        `}

        * {
        font-family: 'Satoshi', sans-serif;
        font-feature-settings: 'pnum' on, 'lnum' on, 'case' on, 'ss03' on,
            'ss04' on, 'liga' off;
    }
`
