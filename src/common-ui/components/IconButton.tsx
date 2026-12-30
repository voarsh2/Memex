import React from 'react'
import styled from 'styled-components'

interface Props extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    'aria-label': string
}

/** An icon action with a real button underneath. Wrap in a TooltipBox */
export default function IconButton(props: React.PropsWithChildren<Props>) {
    return <Button type="button" {...props} />
}

const Button = styled.button`
    appearance: none;
    background: transparent;
    border: 0;
    border-radius: 5px;
    cursor: pointer;
    display: flex;
    margin: 0;
    padding: 0;

    &:hover:not(:disabled) {
        outline: 1px solid ${(props) => props.theme.colors.greyScale3};
    }

    &:focus-visible {
        outline: 2px solid ${(props) => props.theme.colors.prime1};
        outline-offset: 2px;
    }

    &:disabled {
        cursor: not-allowed;
    }
`
