import React from 'react'
import styled, { css } from 'styled-components'
import Icon from './icon'
import type { AllowedDivProps } from './item-box-bottom'
import { ColorThemeKeys } from '../styles/types'

export type ItemBoxVariant = 'new-item' | 'dark-mode'

const StyledItemBox = styled.div<{
    hoverState?: boolean
    variant?: ItemBoxVariant
    active?: boolean
    highlight?: boolean
    background?: ColorThemeKeys
}>`
    font-family: ${(props) => props.theme.fonts.primary};
    background: ${(props) =>
        props.background && props.theme.variant === 'light'
            ? props.theme.colors.greyScale3
            : props.theme.colors.greyScale1};
    box-sizing: border-box;
    border-radius: 10px;
    z-index: 5;
    text-decoration: none;
    position: relative;
    width: 100%;
    border: 1px solid ${(props) => props.theme.colors.greyScale2};
    ${(props) =>
        props.highlight &&
        css`
            outliborderne: 1px solid ${(props) => props.theme.colors.prime1}80;
        `}

    ${(props) =>
        props.hoverState &&
        css`
            border: 1px solid ${(props) => props.theme.colors.prime2}80;
        `}
    ${(props) =>
        props.active &&
        css`
            border: 2px solid ${(props) => props.theme.colors.prime1}80;
        `}
    ${(props) =>
        props.active &&
        props.hoverState &&
        css`
            border: 2px solid ${(props) => props.theme.colors.prime1}50;
        `}

    transition: height 0.3s ease-in-out;
`

const NewPill = styled.div`
    position: absolute;
    left: -10px;
    top: 10px;
    width: fit-content;
    border-radius: 6px;
    color: ${(props) => props.theme.colors.white};
    border: 1px solid ${(props) => props.theme.colors.prime1}60;
    font-size: 12px;
    letter-spacing: 0.5px;
    display: flex;
    align-items: center;
    grid-gap: 5px;
    height: 22px;
    width: 22px;
    justify-content: center;
`

export interface ItemBoxProps {
    children: React.ReactNode
    variant?: ItemBoxVariant
    firstDivProps?: AllowedDivProps
    onMouseEnter?: any
    onMouseLeave?: any
    onMouseOver?: any
    hoverState?: boolean
    active?: boolean
    onRef?: React.Ref<HTMLDivElement>
    highlight?: boolean
    background?: ColorThemeKeys
}

export default function ItemBox(props: ItemBoxProps) {
    return (
        <StyledItemBox
            onMouseEnter={props.onMouseEnter}
            onMouseOver={props.onMouseOver}
            onMouseLeave={props.onMouseLeave}
            variant={props.variant}
            active={props.active}
            {...(props.firstDivProps ?? {})}
            hoverState={props.hoverState}
            highlight={props.highlight}
            ref={props.onRef}
            background={props.background}
        >
            {/* {props.highlight && (
                <NewPill>
                    <Icon
                        hoverOff
                        heightAndWidth="18px"
                        icon="stars"
                        color="prime1"
                    />
                </NewPill>
            )} */}
            {props.children}
        </StyledItemBox>
    )
}
