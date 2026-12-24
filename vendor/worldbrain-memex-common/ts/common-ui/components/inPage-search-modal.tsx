import React, { MouseEventHandler, useEffect, useState } from 'react'
import styled, { keyframes, css } from 'styled-components'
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
    disableBlur?: boolean
    getPortalRoot: (() => HTMLElement) | null
    blockedBackground?: boolean
    centeredElement?: boolean
    positioning?:
        | 'centerCenter'
        | 'topRight'
        | 'topLeft'
        | 'bottomRight'
        | 'bottomLeft'
}

const exitAnimationTimeMS = 200

export const InPageSearchModal: React.FC<React.PropsWithChildren<Props>> = ({
    children,
    width,
    closeComponent,
    targetElementRef,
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
    const [isClosing, setIsClosing] = useState(false) // Use useState to manage isClosing state

    const handleClickAway = () => {
        const clickAwayWrapperExists =
            document.querySelector('.clickawaywrapper') !== null
        if (!clickAwayWrapperExists) {
            setIsClosing(true) // Set isClosing to true to trigger the exit animation

            setTimeout(() => {
                closeComponent() // Close the component after the animation duration
            }, exitAnimationTimeMS + 100) // Ensure this duration matches your animation duration
        }
    }

    const checkIfElementIsFromMemex = (element) => {
        const blurContainer = document.getElementById('BlurContainer')

        if (blurContainer?.contains(element)) {
            return true
        } else if (!blurContainer?.contains(element)) {
            let currentElement = element
            let isClickAwayWrapperParent = false
            while (currentElement) {
                if (currentElement.classList.contains('clickAwayWrapper')) {
                    isClickAwayWrapperParent = true
                    break
                }
                currentElement = currentElement.parentElement
            }
            return isClickAwayWrapperParent
        }
    }

    useEffect(() => {
        // This is here because some host pages will pull their focus away from the modal so some keyboard interactions wont work
        const handleFocusChange = async (event) => {
            const isMemexItem = checkIfElementIsFromMemex(event.target)
            await new Promise((resolve) => setTimeout(resolve, 0))

            if (isMemexItem) {
                if (event.target.nodeName === 'INPUT') {
                    event.target.focus()
                }
            } else {
                const blurContainer = document.getElementById('BlurContainer')
                const hiddenInput = document.createElement('input')
                hiddenInput.type = 'text'
                hiddenInput.style.position = 'absolute'
                hiddenInput.style.opacity = '0'
                hiddenInput.style.height = '0'
                hiddenInput.style.width = '0'
                hiddenInput.style.border = 'none'
                hiddenInput.style.padding = '0'
                hiddenInput.style.margin = '0'
                blurContainer?.appendChild(hiddenInput)
                hiddenInput.focus()
            }
        }

        document.addEventListener('focusin', handleFocusChange)

        return () => {
            document.removeEventListener('focusin', handleFocusChange)
        }
        /////////////////////////
    }, [])

    const renderContent = (isClosing) => (
        <ComponentBox
            positioning={positioning}
            noStyles={noStyles}
            disableBlur={disableBlur}
            onClick={handleClickAway}
            isClosing={isClosing}
        >
            <ContentBox
                onMouseEnter={onMouseEnter}
                onMouseLeave={onMouseLeave}
                width={width}
                onClick={(e) => e.stopPropagation()}
                isClosing={isClosing}
            >
                {children}
            </ContentBox>
        </ComponentBox>
    )

    if (getPortalRoot === null) {
        return renderContent(isClosing)
    }

    const portalRoot = getPortalRoot?.() ?? getDocument().querySelector('body')

    return ReactDOM.createPortal(renderContent(isClosing), portalRoot)
}

const toggleAnimation = (isClosing: boolean) => css`
    animation-name: ${isClosing ? closeAnimation : openAnimation};
    animation-duration: ${exitAnimationTimeMS}ms;
    animation-timing-function: ease-in-out;
    animation-fill-mode: forwards;
`

const openAnimation = keyframes`
 0% { margin-top: 30px; opacity: 0.1 }
 100% { margin-top: 0px; opacity: 1 }
`

const closeAnimation = keyframes`
 0% { margin-top: 0px; opacity: 1 }
 100% { margin-top: 30px; opacity: 0.0 }
`

const ContentBox = styled.div<{ width: string; isClosing: boolean }>`
    ${(props) => toggleAnimation(props.isClosing)}
    overflow: visible;
    min-height: 65%;
    min-width: 75%;
    height: fit-content;
    width: fit-content;
    max-width: 100vw;
    max-height: 100vh;
    border-radius: 30px;
    overflow: hidden;
    scrollbar-width: none;
    box-shadow: 0px 14px 140px 10px ${(props) => props.theme.colors.black2}c2;

    * {
        font-family: 'Satoshi', sans-serif;
        font-feature-settings: 'pnum' on, 'lnum' on, 'case' on, 'ss03' on,
            'ss04' on, 'liga' off;
        /* animation: none; */
        backdrop-filter: none;
    }
`

const toggleAnimationBackground = (isClosing: boolean) => css`
    animation-name: ${isClosing
        ? closeAnimationBackground
        : openAnimationBackground};
    animation-duration: ${exitAnimationTimeMS}ms;
    animation-timing-function: ease-in-out;
    animation-fill-mode: forwards;
`

const openAnimationBackground = keyframes`
 0% { opacity: 0.1 }
 100% { opacity: 1 }
`

const closeAnimationBackground = keyframes`
 0% { opacity: 1 }
 100% { opacity: 0.0 }
`

const ComponentBox = styled.div<{
    width?: string
    noStyles?: boolean
    disableBlur?: boolean
    positioning?: string
    isClosing?: boolean
}>`
    width: ${(props) => (props.width ? props.width : 'fit-content')};
    z-index: 300000000000;
    box-shadow: 0px 24px 48px 0px ${(props) => props.theme.colors.black}c2;
    height: 100vh;
    width: 100vw;
    &::-webkit-scrollbar {
        display: none;
    }
    position: fixed;
    top: 0;
    left: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    scrollbar-width: none;
    /* background: ${(props) => props.theme.colors.greyScale1}90; */
    /* backdrop-filter: blur(2px); */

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

    ${(
        { isClosing }, // Destructure width here
    ) =>
        isClosing &&
        css`
            ${(props) => toggleAnimationBackground(isClosing)}
        `}
`
