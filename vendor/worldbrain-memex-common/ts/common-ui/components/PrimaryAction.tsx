import type { JSX } from 'react'
import React, { useState } from 'react'
import styled, { css } from 'styled-components'
import type { ColorThemeKeys, IconKeys, IconKeysMobile } from '../styles/types'
import Icon from './icon'
import tinycolor from 'tinycolor2'
import { RGBAobjectToString } from './highlightColorPicker/utils'

type ActionType =
    | 'primary'
    | 'secondary'
    | 'tertiary'
    | 'forth'
    | 'glass'
    | 'menuBar'
    | 'naked'
type ActionSize = 'small' | 'medium' | 'large'

const StyledPrimaryAction = styled.button<{
    backgroundColor?: ColorThemeKeys | string
    iconPosition?: 'left' | 'right' | string
    width?: string
    height?: string
    disabled?: boolean
    autoFocus?: boolean
    fontColor?: ColorThemeKeys
    $actionType?: ActionType
    size?: ActionSize
    hasIcon?: 'right' | 'left' | undefined
    contentAlign?: string
    originalImage?: boolean
    active?: boolean
    fullWidth?: boolean
    padding?: string
    icon?: any
    hoverState?: boolean
    hasIconObject?: boolean
}>`
    // general styles
    position: relative;
    white-space: nowrap;
    display: flex;
    justify-content: ${(props) =>
        props.contentAlign ? props.contentAlign : 'center'};
    align-items: center;
    vertical-align: middle;
    width: min-content;
    width: ${(props) => (props.width ? props.width : 'fit-content')};
    height: ${(props) => props.height};
    box-sizing: border-box;
    border-radius: 5px;
    border: none;
    background: none;
    font: inherit;
    cursor: pointer;
    flex-direction: column;
    grid-gap: 0.2rem;

    & * {
        cursor: pointer;
    }

    &:focus {
        outline: none;
    }

    &:focus-visible {
        outline: 2px solid ${(props) => props.theme.colors.prime1};
        outline-offset: 2px;
    }

    ${(props) =>
        props.$actionType === 'primary' &&
        css<ButtonProps>`
            background-position: right;
            background: linear-gradient(35deg, #6ae394 100%, #fafafa 180.34%);

            &:hover {
                background: linear-gradient(
                    239deg,
                    #6ae394 61.87%,
                    #fafafa 121.34%
                );
            }

            ${(props) =>
                props.hoverState &&
                css<ButtonProps>`
                    background: linear-gradient(
                        239deg,
                        #6ae394 61.87%,
                        #fafafa 121.34%
                    );
                `}
        `};
    ${(props) =>
        props.$actionType === 'secondary' &&
        css`
            background: ${(props) => props.theme.colors.white};
            border: 1px solid ${(props) => props.theme.colors.white};

            &:hover {
                background: ${(props) => props.theme.colors.white}90;
                border: 1px solid transparent;

                ${StyledPrimaryActionLinkText} {
                    color: ${(props) => props.theme.colors.black};
                }
            }
        `};

    ${(props) =>
        props.$actionType === 'tertiary' &&
        css`
            background: transparent;
            border: 1px solid transparent;

            &:hover {
                border: 1px solid ${(props) => props.theme.colors.greyScale2};
            }
        `};
    ${(props) =>
        props.$actionType === 'forth' &&
        // TODO: Fix types, css<ButtonProps> suddenly stopped working
        css<any>`
            background: ${(props) => props.theme.colors.greyScale2};

            &:hover {
                background: ${(props) => props.theme.colors.greyScale3};
            }
        `};
    ${(props) =>
        props.$actionType === 'glass' &&
        // TODO: Fix types, css<ButtonProps> suddenly stopped working
        css<any>`
            background: ${(props) => props.theme.colors.black}70;
            backdrop-filter: blur(10px);
            outline: 1px solid ${(props) => props.theme.colors.greyScale3};

            &:hover {
                background: ${(props) => props.theme.colors.greyScale1}95;
            }
        `};
    ${(props) =>
        props.$actionType === 'menuBar' &&
        // TODO: Fix types, css<ButtonProps> suddenly stopped working
        css<any>`
            flex: 1;
            justify-content: center;
            border: none;
            outline: none;

            &:hover {
                background: ${(props) =>
                    props.theme.variant === 'dark'
                        ? props.theme.colors.greyScale2 + '80'
                        : props.theme.colors.greyScale6 + '35'};
            }
        `};
    ${(props) =>
        props.$actionType === 'naked' &&
        // TODO: Fix types, css<ButtonProps> suddenly stopped working
        css<any>`
            justify-content: center;

            &:hover {
                background: ${(props) =>
                    props.theme.variant === 'dark'
                        ? props.theme.colors.greyScale3 + '80'
                        : props.theme.colors.greyScale6 + '35'};
            }
        `};

    ${(props) =>
        props.backgroundColor != null &&
        props.$actionType == 'menuBar' &&
        css<any>`
            background: ${(props) => props.theme.colors[props.backgroundColor]};
        `}

    ${(props) =>
        props.backgroundColor != null &&
        props.$actionType !== 'menuBar' &&
        // TODO: Fix types, css<ButtonProps> suddenly stopped working
        css<any>`
            background: ${(props) => props.theme.colors[props.backgroundColor]};
            border: 1px solid
                ${(props) => props.theme.colors[props.backgroundColor]};

            &:hover {
                background: ${tinycolor(
                    props.theme.colors[props.backgroundColor],
                )
                    .darken(25)
                    .toHexString()};

                ${StyledPrimaryActionLinkText} {
                    color: ${(props) =>
                        props.fontColor
                            ? props.theme.colors[props.fontColor]
                            : props.theme.colors.black};
                }
            }
        `};

    ${(props) =>
        props.size === 'small' &&
        css`
            height: 26px;
            padding: 0 4px;
            grid-gap: 2px;
        `};

    ${(props) =>
        props.size === 'medium' &&
        css`
            height: 34px;
            padding: 0 8px;
            grid-gap: 3px;
            grid-gap: 4px;
        `};

    ${(props) =>
        props.size === 'large' &&
        css`
            height: 44px;
            padding: 0 16px;
            grid-gap: 6px;
        `};
    ${(props) =>
        props.active &&
        props.$actionType === 'tertiary' &&
        css`
            background: ${(props) => props.theme.colors.greyScale2};
        `};
    ${(props) =>
        props.active &&
        props.$actionType === 'menuBar' &&
        css`
            background: ${(props) =>
                props.theme.variant === 'dark'
                    ? props.theme.colors.greyScale3 + '70'
                    : props.theme.colors.greyScale6 + '20'};
        `};

    ${(props) =>
        props.disabled &&
        props.$actionType !== 'tertiary' &&
        css`
            color: ${(props) => props.theme.colors.greyScale4};
            background: ${(props) => props.theme.colors.greyScale2};
            cursor: no-drop;
            border: solid 1px transparent;

            &:hover {
                background: ${(props) => props.theme.colors.greyScale2};
                border: solid 1px ${(props) => props.theme.colors.greyScale2};
            }

            & * {
                cursor: no-drop;
            }
        `};
    ${(props) =>
        props.fullWidth &&
        css`
            width: fill-available;
        `};
    ${(props) =>
        props.height &&
        css<ButtonProps>`
            height: ${(props) => props.height};
        `};
    ${(props) =>
        props.width &&
        css<ButtonProps>`
            width: ${(props) => props.width};
        `};
    ${(props) =>
        props.icon != null &&
        (props.iconPosition == null || props.iconPosition === 'left') &&
        css<ButtonProps>`
            padding-left: 4px;
            padding-right: 10px;
        `};
    ${(props) =>
        props.icon != null &&
        props.iconPosition === 'right' &&
        css<ButtonProps>`
            padding-right: 4px;
            padding-left: 10px;
        `};
    ${(props) =>
        props.hasIconObject &&
        css<ButtonProps>`
            grid-gap: 10px;
            padding-left: 10px;
        `};

    ${(props) =>
        props.padding &&
        css<ButtonProps>`
            padding: ${(props) => props.padding};
        `};

    ${(props) =>
        props.$actionType === 'menuBar' && // TODO: Fix types, css<ButtonProps> suddenly stopped working
        css<ButtonProps>`
            color: ${(props) => props.theme.colors.greyScale6};
        `};
    ${(props) =>
        props.$actionType === 'menuBar' &&
        props.hoverState &&
        // TODO: Fix types, css<ButtonProps> suddenly stopped working
        css<ButtonProps>`
            flex: 1;
            justify-content: center;
            color: ${(props) => props.theme.colors.greyScale7};
            background: ${(props) =>
                props.theme.variant === 'dark'
                    ? props.theme.colors.greyScale2 + '80'
                    : props.theme.colors.greyScale6 + '35'};
        `}
    ${(props) =>
        props.$actionType === 'naked' &&
        props.hoverState &&
        // TODO: Fix types, css<ButtonProps> suddenly stopped working
        css<ButtonProps>`
            justify-content: center;
            color: ${(props) => props.theme.colors.greyScale7};
        `};

    ${(props) =>
        props.$actionType === 'naked' &&
        // TODO: Fix types, css<ButtonProps> suddenly stopped working
        css<ButtonProps>`
            justify-content: center;
            color: ${(props) => props.theme.colors.greyScale5};
        `};
`

const MainLabelContainer = styled.div<{
    iconPosition: 'left' | 'right' | undefined | string
}>`
    display: flex;
    align-items: center;
    justify-content: center;
    grid-gap: 0.2rem;

    ${(props) =>
        props.iconPosition === 'right' &&
        css`
            flex-direction: row-reverse;
        `};
`
const SubLabel = styled.div`
    font-size: 12px;
    font-weight: 400;
    color: ${(props) => props.theme.colors.greyScale4};
`

const StyledPrimaryActionLinkText = styled.span<{
    type?: ActionType
    size?: ActionSize
    active?: boolean
    disabled?: boolean
    bold?: boolean
    fontSize?: string
    fontColor?: ColorThemeKeys
    hoverState?: boolean
}>`
    font-weight: 400;
    font-family: 'Satoshi', sans-serif;
    font-feature-settings:
        'pnum' on,
        'lnum' on,
        'case' on,
        'ss03' on,
        'ss04' on,
        'liga' off;
    white-space: nowrap;
    display: flex;
    grid-gap: 5px;
    letter-spacing: 0.8px;

    ${(props) =>
        props.type === 'primary' &&
        css<ButtonProps>`
            color: ${(props) =>
                props.active
                    ? props.theme.colors.black
                    : props.theme.colors.black};

            ${(props) =>
                props.theme.variant === 'light' &&
                css`
                    color: ${(props) => props.theme.colors.greyScale6};
                `};
        `};
    ${(props) =>
        props.type === 'secondary' &&
        css<ButtonProps>`
            color: ${(props) =>
                props.active
                    ? props.theme.colors.black
                    : props.theme.colors.black};
        `};

    ${(props) =>
        props.type === 'tertiary' &&
        css<ButtonProps>`
            color: ${(props) =>
                props.active || props.hoverState
                    ? props.theme.colors.white
                    : props.theme.colors.greyScale5};
        `};

    ${(props) =>
        props.type === 'forth' &&
        css<ButtonProps>`
            color: ${(props) =>
                props.active
                    ? props.theme.colors.white
                    : props.theme.colors.white};
        `};

    ${(props) =>
        props.type === 'glass' &&
        css<ButtonProps>`
            color: ${(props) =>
                props.active
                    ? props.theme.colors.white
                    : props.theme.colors.greyScale7};
        `};

    ${(props) =>
        props.size === 'small' &&
        css`
            font-size: 12px;
            font-weight: 400;
        `};

    ${(props) =>
        props.size === 'medium' &&
        css`
            font-size: 14px;
            font-weight: 400;
        `};

    ${(props) =>
        props.size === 'large' &&
        css`
            font-size: 14px;
        `};
    ${(props) =>
        props.bold &&
        css`
            font-weight: 700;
        `};
    ${(props) =>
        props.fontSize &&
        css<{ fontSize }>`
            font-size: ${(props) => props.fontSize};
        `};
    ${(props) =>
        props.fontColor &&
        css<{ fontColor }>`
            color: ${(props) => props.theme.colors[props.fontColor]};
        `};

    ${(props) =>
        props.disabled &&
        props.type !== 'tertiary' &&
        css`
            color: ${(props) => props.theme.colors.greyScale4};
        `};
    text-overflow: ellipsis;
`

const StyledIcon = styled(Icon)<{
    type?: ActionType
    size?: 'small' | 'medium' | 'large'
    iconPosition?: string
}>`
    margin-left: -4px;

    ${(props) =>
        props.iconPosition === 'right' &&
        css`
            margin-right: -4px;
            flex-direction: row-reverse;
        `};

    ${(props) =>
        (props.iconPosition === 'left' || props.iconPosition == null) &&
        css`
            margin-left: -4px;
        `};
`

function getIconColor(type?, active?, iconColor?, disabled?, theme?) {
    if (typeof iconColor === 'object') {
        return RGBAobjectToString(iconColor)
    }

    if (disabled) {
        return 'black'
    }

    if (iconColor) {
        if (active) {
            return 'prime1'
        }
        return iconColor
    }

    if (type === 'primary') {
        if (active) {
            return 'prime1'
        }
        return 'black'
    }
    if (type === 'secondary') {
        if (active) {
            return 'prime1'
        }
        return 'black'
    }
    if (type === 'tertiary') {
        if (active) {
            return 'prime1'
        }
        return 'greyScale5'
    }
    if (type === 'forth') {
        if (active) {
            return 'prime1'
        }
        return 'white'
    }
}

function getIconSize(size?, iconSize?) {
    if (iconSize) {
        return iconSize
    }

    if (size === 'small') {
        return '16px'
    }
    if (size === 'medium') {
        return '18px'
    }
    if (size === 'large') {
        return '20px'
    }

    return '20px'
}

export type ButtonProps = {
    label?: React.ReactNode
    subLabel?: string | React.ReactNode
    onClick?: React.MouseEventHandler
    onKeyDown?: React.KeyboardEventHandler<HTMLButtonElement>
    'aria-haspopup'?: React.AriaAttributes['aria-haspopup']
    'aria-expanded'?: boolean
    disabled?: boolean
    innerRef?: React.Ref<HTMLElement>
    fontSize?: string
    backgroundColor?: ColorThemeKeys | string
    fontColor?: ColorThemeKeys
    tabIndex?: number
    icon?: IconKeys | IconKeysMobile | JSX.Element
    iconSize?: string
    iconPosition?: 'right' | 'left' | string | undefined
    width?: string
    iconColor?: ColorThemeKeys | string
    autoFocus?: boolean
    height?: string
    type?: ActionType
    size?: ActionSize
    active?: boolean
    bold?: boolean
    fullWidth?: boolean
    spinningIcon?: boolean
    id?: string
    padding?: string
    hoverState?: boolean
    contentAlign?: string
    originalImage?: boolean
    onMouseUp?: (e: React.MouseEvent<HTMLElement>) => void
    onMouseDown?: (e: React.MouseEvent<HTMLElement>) => void
    onMouseOver?: (e: React.MouseEvent<HTMLElement>) => void
    onMouseEnter?: (e: React.MouseEvent<HTMLElement>) => void
    onMouseLeave?: (e: React.MouseEvent<HTMLElement>) => void
}

export function PrimaryAction(props: ButtonProps) {
    const [hoverState, setHoverState] = useState(false)
    return (
        <StyledPrimaryAction
            type="button"
            autoFocus={props.autoFocus}
            tabIndex={props.tabIndex}
            onClick={props.disabled === true ? undefined : props.onClick}
            onKeyDown={props.onKeyDown}
            aria-haspopup={props['aria-haspopup']}
            aria-expanded={props['aria-expanded']}
            disabled={props.disabled}
            ref={props.innerRef as React.Ref<HTMLButtonElement>}
            backgroundColor={props.backgroundColor}
            fontColor={props.fontColor}
            iconPosition={props.iconPosition}
            width={props.width}
            height={props.height}
            $actionType={props.type}
            size={props.size}
            active={props.active}
            contentAlign={props.contentAlign}
            fullWidth={props.fullWidth}
            id={props.id}
            className={'PrimaryAction'}
            padding={props.padding}
            icon={props.icon}
            hoverState={hoverState || props.hoverState}
            onMouseUp={props.onMouseUp}
            onMouseDown={props.onMouseDown}
            onMouseEnter={(event: React.MouseEvent<HTMLElement>) => {
                if (props.onMouseEnter) {
                    props.onMouseEnter(event)
                }
                setHoverState(true)
            }}
            onMouseLeave={(event: React.MouseEvent<HTMLElement>) => {
                if (props.onMouseLeave) {
                    props.onMouseLeave(event)
                }
                setHoverState(false)
            }}
            onMouseOver={(event: React.MouseEvent<HTMLElement>) => {
                if (props.onMouseOver) {
                    props.onMouseOver(event)
                }
                setHoverState(true)
            }}
            originalImage={props.originalImage}
            hasIconObject={typeof props.icon === 'object'}
        >
            <MainLabelContainer
                iconPosition={props.iconPosition ? props.iconPosition : 'left'}
            >
                {props.icon && typeof props.icon !== 'object' ? (
                    <StyledIcon
                        filePath={props.icon}
                        heightAndWidth={getIconSize(props.size, props.iconSize)}
                        color={getIconColor(
                            props.type,
                            props.active,
                            props.iconColor,
                            props.disabled,
                        )}
                        disabled={props.disabled}
                        hoverOff
                        iconPosition={
                            props.iconPosition ? props.iconPosition : 'left'
                        }
                        spinningIcon={props.spinningIcon}
                        hasLabel={props.label != null}
                        originalImage={props.originalImage}
                    />
                ) : (
                    <>{props.icon}</>
                )}
                {props.label && (
                    <StyledPrimaryActionLinkText
                        type={props.type}
                        size={props.size}
                        active={props.active}
                        fontColor={props.fontColor}
                        fontSize={props.fontSize}
                        bold={props.bold}
                        hoverState={hoverState}
                    >
                        {props.label}
                    </StyledPrimaryActionLinkText>
                )}
            </MainLabelContainer>
            {props.subLabel != null && <SubLabel>{props.subLabel}</SubLabel>}
        </StyledPrimaryAction>
    )
}
