import React from 'react'
import styled, { css } from 'styled-components'

export interface Props {
    background?: 'dark' | 'light'
    heightAndWidth: string
    onClick?: React.MouseEventHandler
}

const IconBorder = styled.div<{
    heightAndWidth: string
}>`
    background: linear-gradient(
        221deg,
        rgba(201, 255, 220, 0.4),
        rgba(90, 91, 97, 0.196)
    );
    height: calc(${(props) => props.heightAndWidth} + 2px);
    width: calc(${(props) => props.heightAndWidth} + 2px);
    display: flex;
    justify-content: center;
    align-items: center;
    border-radius: 8px;
`

const IconFrame = styled.div<{
    heightAndWidth: string
    background: 'dark' | 'light'
    clickable?: boolean
}>`
    display: flex;
    background: ${(props) => props.theme.colors.greyScale2};
    border-radius: 8px;
    height: ${(props) => props.heightAndWidth};
    width: ${(props) => props.heightAndWidth};
    display: flex;
    justify-content: center;
    align-items: center;

    ${(props) =>
        props.background === 'light' &&
        css`
            background-color: ${(props) => props.theme.colors.greyScale2};
        `}
    ${(props) =>
        props.clickable &&
        css`
            cursor: pointer;
            background: ${(props) => props.theme.colors.greyScale2};

            * {
                cursor: pointer;
            }
        `}
`

export default function IconBox(
    props: Props & {
        children: React.ReactNode
    },
) {
    return (
        <IconBorder heightAndWidth={props.heightAndWidth}>
            <IconFrame
                heightAndWidth={props.heightAndWidth}
                background={props.background}
                onClick={props.onClick}
                clickable={!!props.onClick}
            >
                {props.children}
            </IconFrame>
        </IconBorder>
    )
}
