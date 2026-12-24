import React from 'react'
import styled, { css, keyframes } from 'styled-components'
import { IconKeys, ColorThemeKeys } from '../styles/types'

export type IconProps = {
    height?: string
    width?: string
    heightAndWidth?: string
    color?: ColorThemeKeys
    onClick?: any
    rotation?: number
    inline?: boolean
    hoverOff?: boolean
    hoverStyle?: 'outline' | 'background'
    padding?: string
    originalImage?: boolean
    background?: ColorThemeKeys
    darkBackground?: boolean
    active?: boolean
    containerRef?: React.RefObject<HTMLDivElement>
    disabled?: boolean
    opacity?: string
    borderColor?: ColorThemeKeys | 'transparent'
    onMouseEnter?: (e: React.MouseEvent<HTMLDivElement>) => void
    onMouseLeave?: (e: React.MouseEvent<HTMLDivElement>) => void
    spinningIcon?: boolean
    hasLabel?: boolean
    filePath?: string
} & ({ icon: IconKeys | string } | { filePath: string })

const rotate = (rotation: number) => {
    return keyframes`0% {
        transform: rotate(0deg);
    }
    100% {
        transform: rotate(${rotation}deg);
    }`
}

const Spin = keyframes`
        0% {
            transform: rotate(0deg);
        }
        100% {
            transform: rotate(360deg);
        }
`

const StyledIcon = styled.div<{
    icon: IconKeys | string
    height: string
    width: string
    color: ColorThemeKeys
    hoverOff?: boolean
    heightAndWidth?: string
    rotation?: number
    originalImage?: boolean
    background?: ColorThemeKeys
    darkBackground?: boolean
    active?: boolean
    disabled?: boolean
    spinningIcon?: boolean
}>`
    height: ${(props) =>
        props.heightAndWidth ? props.heightAndWidth : props.height};
    width: ${(props) =>
        props.heightAndWidth ? props.heightAndWidth : props.width};

    ${(props) =>
        props.originalImage &&
        css`
            mask-image: none;
            background-image: url(${({ theme }) =>
                theme.icons[props.icon] ?? props.icon});
            background-position: center;
            background-size: contain;
            background-repeat: no-repeat;
        `}

    ${(props) =>
        !props.originalImage &&
        css`
            cursor: ${() => (props.hoverOff ? 'default' : 'pointer')};
            background-color: ${({ theme }) =>
                props.color
                    ? theme.colors[props.color]
                    : theme.colors.greyScale5};
            mask-position: center;
            mask-size: contain;
            mask-repeat: no-repeat;
            mask-image: url(${({ theme }) =>
                theme.icons[props.icon] ?? props.icon});
        `}
    ${(props) =>
        !props.originalImage &&
        props.theme.variant === 'light' &&
        css`
            cursor: ${() => (props.hoverOff ? 'default' : 'pointer')};
            background-color: ${({ theme }) =>
                props.color
                    ? theme.colors[props.color]
                    : theme.colors.greyScale4};
            mask-position: center;
            mask-size: contain;
            mask-repeat: no-repeat;
            mask-image: url(${({ theme }) =>
                theme.icons[props.icon] ?? props.icon});
        `}
    ${(props) =>
        props.rotation &&
        css`
            animation: ${rotate(props.rotation)} 0.2s ease-in-out forwards;
            animation-fill-mode: forwards;
        `}



    ${(props) =>
        props.spinningIcon &&
        css`
            animation: ${Spin} 4s linear infinite reverse;
        `};
`

const IconContainer = styled.span<
    IconProps & { ref?: React.RefObject<HTMLDivElement> }
>`
    padding: ${(props) => (props.padding ? props.padding : '3px')};
    display: flex;
    border-radius: 5px;
    cursor: ${(props) => (props.hoverOff ? 'inherit' : 'pointer')};
    justify-content: center;
    align-items: center;
    height: max-content;

    ${(props) =>
        props.hoverOff
            ? css<IconProps>`
                  border: none;
                  outline: none;
              `
            : css<IconProps>`
                  &:hover {
                      border: none;
                      outline: 1px solid
                          ${(props) => props.theme.colors.greyScale3};
                  }
              `}



    ${(props) =>
        props.theme.variant === 'light' &&
        !props.hoverOff &&
        css`
            &:hover ${StyledIcon} {
                background-color: ${(props) => props.theme.colors.greyScale4};
            }
            &:hover {
                background-color: ${(props) => props.theme.colors.greyScale2};
                outline: 1px solid ${(props) => props.theme.colors.greyScale2};
            }
        `};

    ${(props) =>
        props.active &&
        css<IconProps>`
            background: ${(props) => props.theme.colors.greyScale2};

            &:hover {
                background-color: ${(props) =>
                    props.hoverOff ? 'none' : props.theme.colors.greyScale2};
            }
        `}
    ${(props) =>
        props.darkBackground &&
        css<IconProps>`
            background: ${(props) => props.theme.colors.greyScale1};

            &:hover {
                background-color: ${(props) =>
                    props.hoverOff ? 'none' : props.theme.colors.greyScale2};
            }
        `}
    ${(props) =>
        props.background &&
        css<IconProps>`
            background: ${(props) => props.theme.colors[props.background]};

            &:hover {
                background-color: ${(props) =>
                    props.hoverOff ? 'none' : props.theme.colors.greyScale3};
            }
        `}

    ${(props) =>
        props.borderColor &&
        css<IconProps>`
            outline: 1px solid
                ${(props) => props.theme.colors[props.borderColor]};
        `}
    ${(props) =>
        props.opacity &&
        css<IconProps>`
            opacity: ${(props) => props.opacity};
            backdrop-filter: blur(4px);
            opacity: 0.8;
        `}
    ${(props) =>
        props.inline &&
        css<IconProps>`
            display: inline-flex;
            vertical-align: middle;
        `}
    ${(props) =>
        props.hoverStyle === 'background' &&
        css<IconProps>`
            &:hover {
                background: ${(props) => props.theme.colors.greyScale2};
            }
        `}
`

export default function Icon(props: IconProps) {
    const icon = 'filePath' in props ? props.filePath : props.icon
    const width = props.width ?? props.height
    return (
        <IconContainer
            {...props}
            className={'MemexIcons'}
            ref={props.containerRef}
            onClick={props.disabled ? undefined : props.onClick}
            onMouseEnter={props.disabled ? undefined : props.onMouseEnter}
            hoverStyle={props.hoverStyle}
        >
            <StyledIcon
                height={props.height}
                width={width}
                icon={icon}
                color={props.color}
                hoverOff={props.hoverOff}
                rotation={props.rotation}
                heightAndWidth={props.heightAndWidth}
                originalImage={props.originalImage}
                background={props.background}
                darkBackground={props.darkBackground}
                active={props.active}
                disabled={props.disabled}
                spinningIcon={props.spinningIcon}
            />
        </IconContainer>
    )
}
