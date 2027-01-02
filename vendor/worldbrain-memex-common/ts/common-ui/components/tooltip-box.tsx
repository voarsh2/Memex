import type { JSX } from 'react'
import React, { useEffect, useState } from 'react'
import type Popper from '@popperjs/core'
import { usePopper } from 'react-popper'
import styled, { css } from 'styled-components'
import ReactDOM from 'react-dom'

export interface Props {
    targetElementRef?: HTMLElement
    tooltipText?: React.ReactNode
    placement?: Popper.Placement
    offsetX?: number
    offsetY?: number
    width?: string
    strategy?: Popper.PositioningStrategy
    zIndex?: number
    fullWidthTarget?: boolean
    getPortalRoot: (() => HTMLElement) | null
    hideTooltip?: boolean
    dontCloseOnClick?: boolean
}

export const TooltipBox: React.FC<React.PropsWithChildren<Props>> = ({
    children,
    placement,
    offsetX,
    offsetY,
    tooltipText,
    width,
    strategy,
    zIndex,
    getPortalRoot,
    fullWidthTarget,
    hideTooltip,
    dontCloseOnClick,
}) => {
    const [referenceEl, setReferenceEl] = useState(null)
    const [popperElRef, setPopperElement] = useState(null)
    const [arrowElement, setArrowElement] = useState(null)
    const [isHovered, setIsHovered] = useState(false)
    const [hoverTimer, setHoverTimer] = useState(null) // Store the timer ID using useState
    const hoverDelay = 200 // Delay in milliseconds

    const { styles, attributes } = usePopper(referenceEl, popperElRef, {
        placement: placement ? placement : 'left-start',
        strategy: strategy ? strategy : 'absolute',
        modifiers: [
            {
                name: 'offset',
                options: {
                    offset: [offsetY ? offsetY : 0, offsetX ? offsetX : 10],
                },
            },
        ],
    })

    let portalRoot = null

    try {
        portalRoot =
            getPortalRoot != null
                ? getPortalRoot?.()
                : document.querySelector('body')
    } catch (e) {
        portalRoot = document.querySelector('body')
    }
    const handleMouseEnter = (event) => {
        {
            const timer = setTimeout(() => {
                setIsHovered(true)
            }, hoverDelay)
            setHoverTimer(timer)
        } // Update the timer ID state
    }

    const handleMouseLeave = (event) => {
        if (hoverTimer) {
            clearTimeout(hoverTimer) // Clear the timer using the stored ID
            setHoverTimer(null) // Reset the timer ID state
        }
        setIsHovered(false)
    }

    const handleMouseDown = (event: React.MouseEvent<HTMLDivElement>) => {
        // Only close the tooltip if the click is outside the reference element
        if (!dontCloseOnClick && !referenceEl?.contains(event.target as Node)) {
            setIsHovered(false)
        }
    }

    // Cleanup on component unmount
    useEffect(() => {
        return () => {
            if (hoverTimer) {
                clearTimeout(hoverTimer)
            }
        }
    }, [hoverTimer])

    return (
        <>
            <ReferenceElement
                onMouseEnter={handleMouseEnter}
                onMouseLeave={handleMouseLeave}
                onMouseDown={handleMouseDown}
                ref={setReferenceEl}
                zIndex={zIndex}
                width={width}
                fullWidthTarget={fullWidthTarget}
            >
                {children}
            </ReferenceElement>

            {isHovered &&
                !hideTooltip &&
                tooltipText != null &&
                (getPortalRoot === null ? (
                    <ToolTipBox
                        ref={setPopperElement}
                        width={width}
                        style={styles.popper}
                        {...attributes.popper}
                    >
                        {tooltipText}
                        <ArrowElement
                            ref={setArrowElement}
                            data-popper-arrow
                            style={styles.arrow}
                        />
                    </ToolTipBox>
                ) : (
                    ReactDOM.createPortal(
                        <ToolTipBox
                            ref={setPopperElement}
                            width={width}
                            style={styles.popper}
                            {...attributes.popper}
                        >
                            {tooltipText}
                            <ArrowElement
                                ref={setArrowElement}
                                data-popper-arrow
                                style={styles.arrow}
                            />
                        </ToolTipBox>,
                        portalRoot,
                    )
                ))}
        </>
    )
}

const ArrowElement = styled.div`
    visibility: hidden;
    background: ${(props) => props.theme.colors.greyScale3};

    ::before {
        position: absolute;
        width: 12px;
        height: 12px;
        background: inherit;
    }

    ::before {
        visibility: visible;
        content: '';
        transform: rotate(45deg);
    }
`

const ToolTipBox = styled.div<{
    width: string
}>`
    padding: 5px;
    text-align: center;
    border-radius: 5px;
    display: flex;
    flex-wrap: nowrap;
    align-items: center;
    padding: 8px 10px;
    font-family: 'Satoshi', sans-serif;
    font-feature-settings: 'pnum' on, 'lnum' on, 'case' on, 'ss03' on, 'ss04' on,
        'liga' off;
    justify-content: center;
    color: ${(props) => props.theme.colors.greyScale6};
    border: 1px solid ${(props) => props.theme.colors.greyScale4};
    font-size: 12px;
    line-height: 18px;
    background: ${(props) => props.theme.colors.greyScale3};
    line-break: normal;
    width: ${(props) => (props.width ? props.width : 'max-content')};
    position: relative;
    z-index: 300000000000;

    ${(props) =>
        props.theme.variant === 'light' &&
        css`
            border-color: ${(props) => props.theme.colors.greyScale5};
            background: ${(props) => props.theme.colors.greyScale5};
            backdrop-filter: blur(10px);
            color: ${(props) => props.theme.colors.greyScale1};
        `};

    &[data-popper-placement^='top'] > ${ArrowElement} {
        bottom: 6px;
        margin-left: -8px;

        ::before {
            border-bottom-right-radius: 3px;
            border-right: 1px solid ${(props) => props.theme.colors.greyScale4};
            border-bottom: 1px solid ${(props) => props.theme.colors.greyScale4};
            ${(props) =>
                props.theme.variant === 'light' &&
                css`
                    border-color: ${(props) => props.theme.colors.greyScale5};
                    background: ${(props) => props.theme.colors.greyScale5};
                `};
        }
    }

    &[data-popper-placement^='bottom'] > ${ArrowElement} {
        top: -7px;
        margin-left: -8px;

        ::before {
            border-top-left-radius: 3px;
            border-top: 1px solid ${(props) => props.theme.colors.greyScale4};
            border-left: 1px solid ${(props) => props.theme.colors.greyScale4};
            ${(props) =>
                props.theme.variant === 'light' &&
                css`
                    border-color: ${(props) => props.theme.colors.greyScale5};
                    background: ${(props) => props.theme.colors.greyScale5};
                `};
        }
    }

    &[data-popper-placement^='left'] > ${ArrowElement} {
        margin-top: -7px;
        right: 6px;

        ::before {
            border-top-right-radius: 3px;
            border-top: 1px solid ${(props) => props.theme.colors.greyScale4};
            border-right: 1px solid ${(props) => props.theme.colors.greyScale4};
            ${(props) =>
                props.theme.variant === 'light' &&
                css`
                    border-color: ${(props) => props.theme.colors.greyScale5};
                    background: ${(props) => props.theme.colors.greyScale5};
                `};
        }
    }

    &[data-popper-placement^='right'] > ${ArrowElement} {
        left: -7px;
        margin-top: -6px;

        ::before {
            border-bottom-left-radius: 3px;
            border-bottom: 1px solid ${(props) => props.theme.colors.greyScale4};
            border-left: 1px solid ${(props) => props.theme.colors.greyScale4};
            ${(props) =>
                props.theme.variant === 'light' &&
                css`
                    border-color: ${(props) => props.theme.colors.greyScale5};
                    background: ${(props) => props.theme.colors.greyScale5};
                `};
        }
    }

    > * strong {
        color: ${(props) => props.theme.colors.greyScale7};
        font-weight: 700;
        margin-right: 5px;
    }
`

const ReferenceElement = styled.div<{
    zIndex?: number
    width: any
    fullWidthTarget: boolean
}>`
    position: relative;
    z-index: ${(props) => props.zIndex};
    width: ${(props) => props.fullWidthTarget && '100%'};
    /* &:hover ${ToolTipBox} {
        min-height: 30px;
        padding: 5px;
        text-align: center;
        border-radius: 5px;
        display: flex;
        flex-wrap: nowrap;
        min-width: max-content;
        align-items: center;
        font-family: 'Satoshi', sans-serif;
font-feature-settings: 'pnum' on, 'lnum' on, 'case' on, 'ss03' on, 'ss04' on, 'liga' off;
        justify-content: center;
        color: ${(props) => props.theme.colors.white};
        font-size: 14px;
        background: ${(props) => props.theme.colors.greyScale2};
        width: 80px;
        line-break: normal;
    } */
`

const ComponentBox = styled.div<{ width: string }>`
    box-shadow: 0px 24px 48px 0px ${(props) => props.theme.colors.black};
    border-radius: 12px;
    border: 1px solid ${(props) => props.theme.colors.greyScale3};
    background: ${(props) => props.theme.colors.greyScale1};
    width: ${(props) => (props.width ? props.width : 'fit-content')};
    z-index: 300000000000;
    &::-webkit-scrollbar {
        display: none;
    }

    scrollbar-width: none;
`
