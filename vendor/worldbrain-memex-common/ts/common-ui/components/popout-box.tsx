import React, { MouseEventHandler, useEffect, useState } from 'react'
import type Popper from '@popperjs/core'
import { usePopper } from 'react-popper'
import styled, { keyframes, css } from 'styled-components'
import { ClickAway } from './click-away-wrapper'
import ReactDOM from 'react-dom'

let openPopoutBoxes = 0
export interface Props {
    targetElementRef?: HTMLElement | HTMLDivElement
    // tooltipText?: string | JSX.Element
    placement?: Popper.Placement
    offsetX?: number
    offsetY?: number
    closeComponent?: any
    width?: string
    strategy?: Popper.PositioningStrategy
    noStyles?: boolean
    instaClose?: boolean
    getDocument?: () => Document
    onMouseEnter?: MouseEventHandler
    onMouseLeave?: MouseEventHandler
    disableBlur?: boolean
    getPortalRoot: (() => HTMLElement) | null
    blockedBackground?: boolean
    blockedBackgroundTransparent?: boolean
    centeredElement?: boolean
    clickThrough?: boolean
}

export const PopoutBox: React.FC<React.PropsWithChildren<Props>> = ({
    children,
    placement,
    offsetX,
    offsetY,
    width,
    closeComponent,
    strategy,
    targetElementRef,
    noStyles,
    onMouseEnter,
    onMouseLeave,
    instaClose,
    disableBlur,
    getPortalRoot,
    blockedBackground,
    blockedBackgroundTransparent,
    getDocument = () => document,
    clickThrough,
}) => {
    const [popperElRef, setPopperElement] = useState<HTMLElement>(null)
    const [hasInitUpdateRun, setInitUpdateRun] = useState(false)

    let currentPopoutBoxId = 0
    openPopoutBoxes++
    currentPopoutBoxId = openPopoutBoxes

    const handleClickAway = () => {
        if (openPopoutBoxes === currentPopoutBoxId) {
            openPopoutBoxes--
        }
        closeComponent()
    }

    useEffect(() => {
        const handleEscape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.stopPropagation() // Prevents the event from bubbling up
                handleClickAway()
            }
        }

        document.addEventListener('keydown', handleEscape)

        return () => {
            document.removeEventListener('keydown', handleEscape)
        }
    }, [])

    const { styles, attributes, update } = usePopper(
        targetElementRef,
        popperElRef,
        {
            placement: placement ? placement : 'left-start',
            strategy: strategy ? strategy : 'fixed',
            modifiers: [
                {
                    name: 'offset',
                    options: {
                        offset: [offsetY ? offsetY : 0, offsetX ? offsetX : 0],
                    },
                },
                {
                    name: 'preventOverflow',
                    options: {
                        altAxis: true,
                        padding: 20,
                    },
                },
                // {
                //     name: 'computeStyle',
                //     options: {
                //         enabled: false,
                //         gpuAcceleration: false,
                //     },
                // },
            ],
        },
    )

    const renderContent = () => {
        // This exists to run popper's update function to compute its DOM position very shortly after rendering.
        //  This solves a problem we were having where the initial positioning was incorrect until the user did
        //  some interaction that triggered a re-render, like scroll state change. It's very hacky and may not work
        //  on sufficiently slow machines. 100ms was chosen as it was the first number which seemed to consistently
        //  work at 6x CPU slowdown on an M2 Max.
        if (!hasInitUpdateRun && update != null) {
            setTimeout(async () => {
                setInitUpdateRun(true)
                await update()
            }, 150)
        }

        return (
            <ClickAway
                instaClose={instaClose}
                getDocument={getDocument}
                referenceElement={popperElRef}
                onClickAway={handleClickAway}
                targetElementRef={targetElementRef}
                blockedBackground={blockedBackground}
                blockedBackgroundTransparent={blockedBackgroundTransparent}
                clickThrough={clickThrough}
            >
                <ComponentBox
                    ref={setPopperElement}
                    style={styles.popper}
                    noStyles={noStyles}
                    disableBlur={disableBlur}
                    id={'popout-boxes'}
                    {...attributes.popper}
                >
                    <ContentBox
                        onMouseEnter={onMouseEnter}
                        onMouseLeave={onMouseLeave}
                        {...attributes.popper}
                        width={width}
                    >
                        {children}
                    </ContentBox>
                </ComponentBox>
            </ClickAway>
        )
    }

    if (getPortalRoot === null) {
        return renderContent()
    }
    const portalRoot = getPortalRoot?.() ?? getDocument().querySelector('body')

    return ReactDOM.createPortal(renderContent(), portalRoot)
}

const openAnimation = keyframes`
 0% { max-height: 0px; max-width: 0px; opacity: 0 }
 50% { opacity: 0 }
 100% { max-height: 800px; max-width: 800px; opacity: 1 }
`
const openAnimation2 = keyframes`
 0% { max-height: 0px; max-width: 0px; opacity: 0; margin-top: -14px }
 50% { opacity: 0 }
 100% { max-height: 800px; max-width: 800px; opacity: 1; margin-top: 0px }
`
const increaseOpacity = keyframes`
 0% { opacity: 0 }
 100% { opacity: 1 }
`

const ContentBox = styled.div<{ width: string }>`
    animation-name: ${openAnimation2};
    animation-duration: 100ms;
    animation-delay: 50ms;
    animation-timing-function: ease-in;
    animation-fill-mode: forwards;
    overflow: visible;
    width: ${(props) => (props.width ? props.width : 'fit-content')};

    /* transition: all 2s ease-in-out; */

    scrollbar-width: none;
    /* 
    animation-name: ${increaseOpacity};
        animation-duration: 0.1s;
        animation-delay: 0.3s;
        animation-timing-function: ease-in-out;
        animation-fill-mode: forwards; */
`

const ComponentBox = styled.div<{
    width?: string
    noStyles?: boolean
    disableBlur?: boolean
}>`
    animation-name: ${openAnimation};
    animation-duration: 100ms;
    animation-timing-function: ease-in;
    animation-fill-mode: forwards;
    width: ${(props) => (props.width ? props.width : 'fit-content')};
    z-index: 24534535435;

    border: 1px solid ${(props) => props.theme.colors.greyScale3};
    background: ${(props) =>
        props.theme.variant === 'dark'
            ? props.theme.colors.greyScale1_5
            : props.theme.colors.greyScale7};
    box-shadow: 0px 14px 40px 6px ${(props) => props.theme.colors.black2}c2;

    &::-webkit-scrollbar {
        display: none;
    }
    border-radius: 12px;
    scrollbar-width: none;

    ${(props) =>
        props.noStyles &&
        css`
            border: none;
            background: none;
            box-shadow: none;
        `}
    ${(props) =>
        props.disableBlur &&
        css`
            background: ${(props) =>
                props.theme.variant === 'dark'
                    ? props.theme.colors.greyScale1_5
                    : props.theme.colors.greyScale7};
            backdrop-filter: none;
        `}

    ${(props) =>
        props.theme.variant === 'light' &&
        css`
            box-shadow: ${(props) =>
                props.theme.borderStyles.boxShadowHoverElements};
            border: 1px solid
                ${(props) => props.theme.borderStyles.borderHoverElements};
        `};
`
