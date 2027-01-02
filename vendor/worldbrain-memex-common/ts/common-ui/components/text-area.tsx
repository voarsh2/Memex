import type { JSX } from 'react'
import React, {
    ChangeEventHandler,
    MouseEventHandler,
    Component,
    KeyboardEventHandler,
} from 'react'
import styled, { css } from 'styled-components'
import { ColorThemeKeys, IconKeys } from '../styles/types'
import Icon from './icon'

interface Props {
    background?: 'dark' | 'light' | ColorThemeKeys
    height?: string
    minHeight?: string
    maxHeight?: string
    width?: string
    placeholder?: string
    icon?: IconKeys | JSX.Element
    value?: string
    onKeyUp?: KeyboardEventHandler<HTMLTextAreaElement>
    ref?: React.Ref<HTMLTextAreaElement>
    onChange?: ChangeEventHandler
    disabled?: boolean
    onClick?: MouseEventHandler
    type?: string
    onKeyDown?: KeyboardEventHandler<HTMLTextAreaElement>
    notResizable?: boolean
    textColor?: ColorThemeKeys
    actionButton?: JSX.Element
    autoFocus?: boolean
    defaultValue?: string
    borderColor?: ColorThemeKeys
}

interface State {
    numberOfLines: number
}

export default class TextArea extends Component<Props, State> {
    textAreaRef = React.createRef<HTMLTextAreaElement>()

    constructor(props: Props) {
        super(props)
        this.state = {
            numberOfLines: 1,
        }
    }

    componentDidMount() {
        if (this.props.autoFocus) {
            setTimeout(() => {
                const textArea = this.textAreaRef.current
                if (textArea) {
                    const length =
                        (this.props.value?.length || textArea.value?.length) ??
                        0
                    textArea.setSelectionRange(length, length)
                }
            }, 50)
        }

        this.adjustHeight()
    }

    componentDidUpdate(prevProps: Props) {
        this.adjustHeight()
    }

    adjustHeight = () => {
        const textArea = this.textAreaRef.current
        if (textArea) {
            textArea.style.height = 'auto' // Reset height to shrink if text is removed
            textArea.style.height = textArea.scrollHeight + 'px'
        }
    }

    render() {
        const { numberOfLines } = this.state
        const {
            icon,
            placeholder,
            value,
            onChange,
            onKeyDown,
            onKeyUp,
            disabled,
            notResizable,
            textColor,
            height,
            autoFocus,
            onClick,
            minHeight,
            actionButton,
            borderColor,
        } = this.props

        return (
            <TextFieldContainer
                onClick={onClick}
                hasIcon={!!icon}
                background={this.props.background}
                borderColor={borderColor}
            >
                {icon && React.isValidElement(icon) && (
                    <IconContainer>{icon}</IconContainer>
                )}
                {icon &&
                    typeof icon === 'string' &&
                    !React.isValidElement(icon) && (
                        <IconContainer>
                            <Icon
                                filePath={icon}
                                heightAndWidth="20px"
                                hoverOff
                            />
                        </IconContainer>
                    )}
                <Input
                    ref={this.props.ref ?? this.textAreaRef}
                    rows={numberOfLines}
                    placeholder={placeholder}
                    value={value}
                    onChange={onChange}
                    onKeyDown={onKeyDown}
                    autoComplete="off"
                    disabled={disabled}
                    onKeyUp={onKeyUp}
                    notResizable={notResizable}
                    textColor={textColor}
                    contentEditable={true}
                    hasIcon={!!icon}
                    autoFocus={autoFocus}
                    morethanOneLine={numberOfLines > 1}
                    height={height}
                    minHeight={this.props.minHeight}
                    maxHeight={this.props.maxHeight}
                    defaultValue={this.props.defaultValue}
                />
                {actionButton && actionButton}
            </TextFieldContainer>
        )
    }
}

const TextFieldContainer = styled.div<{
    hasIcon?: boolean
    height?: string
    minHeight?: string
    maxHeight?: string
    background: 'dark' | 'light' | ColorThemeKeys
    borderColor: ColorThemeKeys
}>`
    width: fill-available;
    width: -moz-available;
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    background-color: ${(props) => props.theme.colors.greyScale2};
    border-radius: 8px;
    height: ${(props) => (props.height ? props.height : 'fit-content')};

    flex: 1;
    position: relative;

    &::-webkit-scrollbar {
        display: none;
    }

    scrollbar-width: none;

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

    ${(props) =>
        props.hasIcon &&
        css`
            padding: 0 0 0 15px;
        `};
    ${(props) =>
        props.background &&
        css<any>`
            background-color: ${(props) =>
                props.theme.colors[props.background]};
        `};
    ${(props) =>
        props.borderColor &&
        css<any>`
            outline: 1px solid
                ${(props) => props.theme.colors[props.borderColor]};
        `};
`

const Input = styled.textarea<{
    notResizable: boolean
    textColor: ColorThemeKeys
    height: string
    minHeight: string
    maxHeight: string
    hasIcon?: boolean
    morethanOneLine?: boolean
}>`
    resize: vertical;

    ${(props) =>
        props.notResizable &&
        css`
            resize: none;
        `}

    &::-webkit-scrollbar {
        display: none;
    }

    scrollbar-width: none;
    display: flex;
    align-items: center;
    overflow: scroll;
    width: inherit;
    font-size: 14px;
    white-space: pre-wrap;
    line-height: 22px;
    border: none;
    background-color: transparent;
    color: ${(props) =>
        props.textColor
            ? props.theme.colors[props.textColor]
            : props.theme.colors.white};
    font-weight: 400;
    font-family: ${(props) => props.theme.fonts.primary};
    min-height: ${(props) => (props.minHeight ? props.minHeight : '24px')};
    max-height: ${(props) => props.maxHeight && props.maxHeight};

    padding: 10px;
    &::placeholder {
        color: ${(props) => props.theme.colors.greyScale5};
        align-self: center;
        vertical-align: middle;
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
    ${(props) =>
        props.hasIcon &&
        css`
            padding: 10px 10px 10px 10px;
        `};
    ${(props) =>
        props.hasIcon &&
        props.morethanOneLine &&
        css`
            padding-bottom: 10px;
        `};
`

const IconContainer = styled.div`
    display: flex;
    margin-top: 8px;
`
