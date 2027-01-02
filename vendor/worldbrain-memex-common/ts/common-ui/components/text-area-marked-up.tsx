import type { JSX } from 'react'
import React, { ChangeEventHandler } from 'react'
import styled, { css } from 'styled-components'
import { ColorThemeKeys, IconKeys } from '../styles/types'
import Icon from './icon'

export interface Props {
    background?: 'dark' | 'light'
    height?: string
    width?: string
    icon?: IconKeys
    placeholder?: string
    value?: string
    onChange?: ChangeEventHandler
    disabled?: boolean
    type?: string
    onKeyDown?: React.KeyboardEventHandler
    notResizable?: boolean
    textColor?: ColorThemeKeys
    markedUpEditor?: boolean
}

function transformToSpecialChars(str: string): JSX.Element[] {
    const elements: JSX.Element[] = []

    for (let i = 0; i < str.length; i++) {
        if (str[i] === '\n') {
            elements.push(<br className="lineBreak" key={i} />)
        } else if (str[i] === ' ') {
            elements.push(
                <span className={'space'} key={i}>
                    {' '}
                </span>,
            )
        } else {
            elements.push(
                <span className="regularCharacter" key={i}>
                    {str[i]}
                </span>,
            )
        }
    }
    return elements
}

export default function TextAreaMarkedUp(props: Props) {
    const shadowValue = transformToSpecialChars(props.value)

    return (
        <TextFieldContainer style={{ position: 'relative' }}>
            {props.icon && (
                <Icon filePath={props.icon} heightAndWidth="20px" hoverOff />
            )}
            {props.markedUpEditor && (
                <StyledBackground>{shadowValue}</StyledBackground>
            )}
            <Input
                placeholder={props.placeholder}
                value={props.value}
                onChange={props.onChange}
                onKeyDown={props.onKeyDown}
                autoComplete="off"
                disabled={props.disabled}
                notResizable={false}
                textColor={props.textColor}
                style={{
                    background: 'transparent',
                    zIndex: 2,
                    overflow: 'hidden',
                    height: 'fit-content',
                }}
                id="CopyPasterTextArea"
                markedUpEditor={props.markedUpEditor}
            />
        </TextFieldContainer>
    )
}

const TextFieldContainer = styled.div`
    height: fit-content;
    width: 100%;
    display: flex;
    justify-content: space-between;
    align-items: center;
    background-color: ${(props) => props.theme.colors.greyScale2};
    border-radius: 5px;
    flex: 1;
    min-height: fit-content;
    resize: both;
    min-height: 300px;
    overflow: scroll;

    &:focus-within {
        outline: 1px solid ${(props) => props.theme.colors.greyScale4};
    }

    ${(props) =>
        props.theme.variant === 'light' &&
        css`
            &:focus-within {
                outline: 1px solid ${(props) => props.theme.colors.greyScale2};
            }
        `};
`

const Input = styled.textarea<{
    notResizable: boolean
    textColor: ColorThemeKeys
    markedUpEditor: boolean
}>`
    min-height: 100px;
    ${(props) =>
        props.notResizable &&
        css`
            resize: none;
        `}

    height: fit-content;
    padding: 14px;
    width: inherit;
    font-size: 15px;
    line-height: 22px;
    border: none;
    background-color: transparent;
    height: 44px;
    color: ${(props) =>
        props.textColor
            ? props.theme.colors[props.textColor]
            : props.theme.colors.white};
    font-weight: 300;
    font-family: ${(props) => props.theme.fonts.primary};
    overflow: visible;
    white-space: pre;
    position: absolute;
    top: 0px;
    left: 0px;
    width: fill-available;
    width: -moz-available;
    height: fill-available;
    height: -moz-available;
    letter-spacing: 2px;
    overflow: visible;
    height: fit-content;

    &::placeholder {
        color: ${(props) => props.theme.colors.greyScale5};
    }

    &:focus {
        outline: none;
    }

    &:focus ${TextFieldContainer} {
        outline: 1px solid ${(props) => props.theme.colors.greyScale3};
    }

    ${(props) =>
        props.theme.variant === 'light' &&
        css`
            &:focus {
                outline: 1px solid ${(props) => props.theme.colors.greyScale2};
            }
        `};
`

const StyledBackground = styled.div<{ notResizable? }>`
    z-index: 1;
    color: transparent;
    pointer-events: none;
    color: ${(props) => props.theme.colors.greyScale4};
    white-space: pre;
    min-height: 100px;
    ${(props) =>
        props.notResizable &&
        css`
            resize: none;
        `}

    height: fit-content;
    padding: 14px;
    width: inherit;
    font-size: 15px;
    line-height: 22px;
    border: none;
    background-color: transparent;
    height: 44px;
    color: transparent;
    font-weight: 300;
    font-family: ${(props) => props.theme.fonts.primary};
    overflow: visible;
    position: absolute;
    top: 0px;
    left: 0px;
    width: fill-available;
    width: -moz-available;
    height: fill-available;
    height: -moz-available;
    letter-spacing: 1px;
    height: fit-content;

    .markupNewline {
        color: blue; // Choose a color for newline character
        display: block; // This will make the next character go to the next line
    }

    br {
        margin: 0;
        padding: 0;
        line-height: 0;
    }

    .space {
        border-right: 0.5px solid ${(props) => props.theme.colors.greyScale4};
        border-left: 0.5px solid ${(props) => props.theme.colors.greyScale4};
    }

    .markupSpace {
        background: ${(props) => props.theme.colors.greyScale3};
        margin-right: 0.2px;
    }
    .markupSpaceAlternative {
        background: ${(props) => props.theme.colors.greyScale4};
    }
    .regularCharacter {
        margin-right: 0.12px;
    }

    .markupTab {
        color: ${(props) => props.theme.colors.greyScale4};
    }
`
