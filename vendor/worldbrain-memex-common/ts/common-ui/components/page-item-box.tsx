import React from 'react'
import styled from 'styled-components'
import type { AllowedDivProps } from './item-box-bottom'

export type ItemBoxVariant = 'new-item' | 'dark-mode'

const StyledItemBox = styled.div<{ variant?: ItemBoxVariant }>`
    font-family: ${(props) => props.theme.fonts.primary};
    background: ${(props) => props.theme.colors.greyScale1};
    box-sizing: border-box;
    border-radius: 12px;
    text-decoration: none;
    width: 100%;
`

export default function ItemBox(props: {
    children: React.ReactNode
    variant?: ItemBoxVariant
    firstDivProps?: AllowedDivProps
}) {
    return (
        <StyledItemBox variant={props.variant} {...(props.firstDivProps ?? {})}>
            {props.children}
        </StyledItemBox>
    )
}
