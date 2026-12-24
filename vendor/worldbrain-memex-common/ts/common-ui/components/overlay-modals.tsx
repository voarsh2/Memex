import React, { MouseEventHandler, useEffect, useState } from 'react'
import styled, { keyframes, css } from 'styled-components'
import { ClickAway } from './click-away-wrapper'
import ReactDOM from 'react-dom'

export interface Props {
    targetElementRef?: HTMLElement | HTMLDivElement
    // tooltipText?: string | JSX.Element
    closeComponent?: any
    width?: string
    noStyles?: boolean
    instaClose?: boolean
    getDocument?: () => Document
    onMouseEnter?: MouseEventHandler
    onMouseLeave?: MouseEventHandler
    mode?: 'image-preview'
    disableBlur?: boolean
    getPortalRoot: (() => HTMLElement) | null
    blockedBackground?: boolean
    positioning?:
        | 'centerCenter'
        | 'topRight'
        | 'topLeft'
        | 'bottomRight'
        | 'bottomLeft'
}

export const OverlayModals: React.FC<React.PropsWithChildren<Props>> = ({
    children,
    width,
    closeComponent,
    targetElementRef,
    mode,
    noStyles,
    onMouseEnter,
    onMouseLeave,
    instaClose,
    disableBlur,
    getPortalRoot,
    blockedBackground,
    positioning,
    getDocument = () => document,
}) => {
    const handleClickAway = () => {
        closeComponent()
    }

    const hasNoTargetElement = !targetElementRef

    const renderContent = () => (
        <ClickAway
            instaClose={instaClose}
            getDocument={getDocument}
            onClickAway={handleClickAway}
            targetElementRef={targetElementRef}
            blockedBackground={blockedBackground}
            centeredElement={positioning === 'centerCenter'}
        >
            <ComponentBox
                noStyles={noStyles}
                disableBlur={disableBlur}
                mode={mode}
            >
                <ContentBox
                    onMouseEnter={onMouseEnter}
                    onMouseLeave={onMouseLeave}
                    width={width}
                    mode={mode}
                >
                    {children}
                </ContentBox>
            </ComponentBox>
        </ClickAway>
    )

    if (getPortalRoot === null) {
        return renderContent()
    }
    const portalRoot = getPortalRoot?.() ?? getDocument().querySelector('body')

    return ReactDOM.createPortal(renderContent(), portalRoot)
}

const openAnimation = keyframes`
 0% { max-height: 0px; max-width: 0px; opacity: 0 }
 100% { max-height: 800px; max-width: 800px; opacity: 1 }
`
const increaseOpacity = keyframes`
 0% { opacity: 0 }
 100% { opacity: 1 }
`

const ContentBox = styled.div<{ width: string; mode: string }>`
    /* animation-name: ${openAnimation}; */
    animation-duration: 0.15s;
    animation-timing-function: ease-in-out;
    animation-fill-mode: forwards;
    width: ${(props) => (props.width ? props.width : 'fit-content')};
    max-height: 100%;
    max-width: 100%;
    /* box-shadow: 0px 14px 140px 10px ${(props) =>
        props.theme.colors.black2}c2; */
    border-radius: 12px;
    overflow-y: auto;
    display: flex;
    justify-content: center;

    ::-webkit-scrollbar {
        background: transparent;
        width: 8px;
    }

    /* Track */
    ::-webkit-scrollbar-track {
        background: transparent;
        margin: 2px 0px 2px 0px;
        width: 8px;
        padding: 1px;
    }

    /* Handle */
    ::-webkit-scrollbar-thumb {
        background: ${(props) => props.theme.colors.greyScale2};
        border-radius: 10px;
        width: 4px;
    }

    /* Handle on hover */
    ::-webkit-scrollbar-thumb:hover {
        background: ${(props) => props.theme.colors.greyScale3};
        cursor: pointer;
    }

    /* ${(props) =>
        props.theme.variant === 'light' &&
        css`
            box-shadow: ${(props) =>
                props.theme.borderStyles.boxShadowHoverElements};
            border: 1px solid
                ${(props) => props.theme.borderStyles.borderHoverElements};
        `}; */
`
/* transition: all 2s ease-in-out; */
/* * {
        animation-name: ${increaseOpacity};
        animation-duration: 0.1s;
        animation-delay: 0.05s;
        animation-timing-function: ease-in-out;
        animation-fill-mode: forwards;
    } */

const ComponentBox = styled.div<{
    width?: string
    noStyles?: boolean
    disableBlur?: boolean
    mode?: string
}>`
    width: ${(props) => (props.width ? props.width : 'fit-content')};
    z-index: 300000000000;
    border: 1px solid ${(props) => props.theme.colors.greyScale3};
    box-shadow: 0px 8px 26px 4px ${(props) => props.theme.colors.black2}c2;
    background: ${(props) => props.theme.colors.black};

    &::-webkit-scrollbar {
        display: none;
    }
    scrollbar-width: none;
    overflow: scroll;
    border-radius: 12px;
    max-height: 100vh;
    max-width: 100vw;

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
        props.mode === 'image-preview' &&
        css`
            max-width: 80%;
            max-height: 80%;
        `}
`
