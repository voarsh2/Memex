import * as React from 'react'
import styled, { keyframes } from 'styled-components'

const defaultSize = 40
const defaultSpeed = 1

export default function LoadingIndicator(props: {
    size?: number
    speed?: number
    margin?: string
}) {
    return (
        <>
            <LoadingSpinner
                speed={props.speed ? props.speed : defaultSpeed}
                size={props.size ? props.size : defaultSize}
                margin={props.margin}
            />
        </>
    )
}

const spin = () => {
    return keyframes`0% {
      transform: translate3d(-50%, -50%, 0) rotate(0deg);
    }
    100% {
      transform: translate3d(-50%, -50%, 0) rotate(360deg);
    }`
}

const LoadingSpinner = styled.div<{
    size?: number
    speed?: number
    margin: string
}>`
    position: relative;
    width: ${(props) => props.size}px;
    height: ${(props) => props.size}px;
    margin: ${(props) => props.margin};

    &::before {
        animation: ${spin}
            ${(props) => (props.speed ? props.speed : defaultSpeed)}s infinite
            linear;
        animation-play-state: inherit;
        border: ${(props) => (props.size > 29 ? 'solid 4px' : 'solid 2px')};
        border-color: ${(props) => props.theme.colors.greyScale3};

        border-bottom-color: ${(props) => props.theme.colors.prime1};
        border-radius: 50%;
        content: '';
        height: ${(props) => props.size}px;
        width: ${(props) => props.size}px;
        position: absolute;
        transform: translate3d(-50%, -50%, 0);
        will-change: transform;
        left: calc(${(props) => props.size}px / 2);
        top: calc(${(props) => props.size}px / 2);
    }
`
