import type { JSX } from 'react'
import React, { ChangeEventHandler } from 'react'
import styled, { css } from 'styled-components'
import { ColorThemeKeys, IconKeys } from '../styles/types'
import Icon from './icon'

export interface Props {
    id?: string
    background?: ColorThemeKeys
    height?: string
    width?: string
    icon?: IconKeys
    placeholder?: string
    value?: string
    onChange?: ChangeEventHandler<HTMLInputElement>
    disabled?: boolean
    type?: string
    onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>
    onKeyUp?: React.KeyboardEventHandler<HTMLInputElement>
    componentRef?: React.RefObject<HTMLInputElement>
    autoFocus?: boolean
    textColor?: ColorThemeKeys
    iconSize?: string
    fontSize?: string
    onClick?: (e) => void
    actionButton?: JSX.Element
    element?: JSX.Element
    padding?: string
    initialValue?: string
    borderRadius?: string
}

export default function TextField(props: Props) {
    if (props.autoFocus && props.componentRef?.current) {
        setTimeout(() => {
            props.componentRef.current.focus()
        }, 100)
    }

    return (
        <TextFieldContainer
            width={props.width}
            height={props.height}
            background={props.background}
            padding={props.padding}
            borderRadius={props.borderRadius}
        >
            {props.icon && (
                <Icon
                    filePath={props.icon}
                    heightAndWidth={props.iconSize ? props.iconSize : '20px'}
                    hoverOff
                />
            )}
            {props.element && props.element}
            <Input
                /* @ts-ignore */
                id={props.id}
                placeholder={props.placeholder}
                type={props.type}
                value={props.value}
                onChange={props.onChange}
                onKeyDown={props.onKeyDown}
                onKeyUp={props.onKeyUp}
                autoComplete="off"
                disabled={props.disabled}
                ref={props.componentRef}
                autoFocus={props.autoFocus}
                textColor={props.textColor}
                onClick={props.onClick}
                fontSize={props.fontSize}
                defaultValue={props.initialValue}
            />
            {props.actionButton && props.actionButton}
        </TextFieldContainer>
    )
}

const TextFieldContainer = styled.div<{
    width: string
    background: ColorThemeKeys
    height: string
    padding: string
    borderRadius?: string
}>`
    height: ${(props) => (props.height ? props.height : '44px')};
    width: ${(props) => (props.width ? props.width : 'fill-available')};
    box-sizing: border-box;
    display: flex;
    justify-content: space-between;
    align-items: center;
    background-color: ${(props) =>
        props.background
            ? props.theme.colors[props.background]
            : props.theme.colors.greyScale2};
    border-radius: ${(props) => props.borderRadius ?? '5px'};
    padding: ${(props) => (props.padding ? props.padding : '0px 10px')};
    flex: ${(props) => (props.width ? '0' : '1')};
    grid-gap: 10px;

    &:focus-within {
        outline: 1px solid ${(props) => props.theme.colors.greyScale3};
        background-color: ${(props) =>
            props.background
                ? props.theme.colors[props.background]
                : props.theme.colors.greyScale2};
    }

    ${(props) =>
        props.theme.variant === 'light' &&
        css`
            &:focus-within {
                outline: 1px solid ${props.theme.colors.greyScale2};
                background-color: ${props.background
                    ? props.theme.colors[props.background]
                    : props.theme.colors.greyScale2};
            }
        `};
`

const Input = styled.input<{
    textColor: ColorThemeKeys
    fontSize: string
}>`
    font-size: ${(props) => (props.fontSize ? props.fontSize : '14px')};
    line-height: 18px;
    border: none;
    background-color: transparent;
    width: fill-available;
    width: -moz-available;
    width: inherit;
    color: ${(props) =>
        props.textColor
            ? props.theme.colors[props.textColor]
            : props.theme.colors.white};
    font-weight: 400;
    font-family: ${(props) => props.theme.fonts.primary};
    font-feature-settings: 'pnum' on, 'lnum' on, 'case' on, 'ss03' on, 'ss04' on,
        'liga' off;
    outline: none;
    height: inherit;

    &::placeholder {
        color: ${(props) => props.theme.colors.greyScale5};
    }

    &:focus {
        outline: none;
    }

    &:focus ${TextFieldContainer} {
        outline: 1px solid ${(props) => props.theme.colors.greyScale3};
    }

    /* ${(props) =>
        props.theme.variant === 'light' &&
        css`
            &:focus {
                outline: 1px solid ${(props) => props.theme.colors.greyScale2};
            }
        `}; */
`
