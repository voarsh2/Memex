import React from 'react'
import styled from 'styled-components'

interface Props extends Omit<
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    'aria-label'
> {
    'aria-label': string
}

/** The icon action used by page-copy controls, with a real button underneath. */
export default function PageVersionIconButton({
    children,
    title,
    ...props
}: React.PropsWithChildren<Props>) {
    return (
        <Button title={title ?? props['aria-label']} {...props}>
            {children}
        </Button>
    )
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
