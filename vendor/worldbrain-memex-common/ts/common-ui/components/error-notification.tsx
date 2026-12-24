import React from 'react'
import styled from 'styled-components'
import { PrimaryAction } from './PrimaryAction'
import { OverlayModals } from './overlay-modals'

const StyledErrorBox = styled.div`
    font-family: ${(props) => props.theme.fonts.primary};
    width: 100%;
    padding: 20px 20px;
    display: flex;
    justify-content: flex-start;
    flex-direction: column;
    align-items: center;
    grid-gap: 10px;
    width: fit-content;
    min-width: 250px;
    max-width: 400px;
    border: 1px solid ${(props) => props.theme.colors.greyScale3};
    background: ${(props) =>
        props.theme.variant === 'dark'
            ? props.theme.colors.greyScale1_5
            : props.theme.colors.greyScale7};
    &::-webkit-scrollbar {
        display: none;
    }
    border-radius: 12px;
    scrollbar-width: none;
`

const Title = styled.div`
    color: ${(props) => props.theme.colors.warning};
    font-size: 16px;
    font-weight: 900;
`

const ErrorMessage = styled.div`
    color: ${(props) => props.theme.colors.greyScale7};
    font-size: 14px;
    margin-bottom: 10px;
`

export interface ErrorNotificationProps {
    title: string
    errorMessage: string
    closeComponent: () => void
    positioning?:
        | 'centerCenter'
        | 'topRight'
        | 'topLeft'
        | 'bottomRight'
        | 'bottomLeft'
    getPortalRoot: () => HTMLElement
    blockedBackground?: boolean
    width?: string
}

export const ErrorNotification: React.FC<ErrorNotificationProps> = ({
    title,
    errorMessage,
    closeComponent,
    getPortalRoot,
    blockedBackground,
    positioning = 'centerCenter',
}) => {
    return (
        <OverlayModals
            closeComponent={closeComponent}
            getPortalRoot={getPortalRoot}
            blockedBackground={blockedBackground}
            width="fit-content"
            positioning={positioning}
        >
            <StyledErrorBox>
                <Title>{title}</Title>
                <ErrorMessage>{errorMessage}</ErrorMessage>
                <PrimaryAction
                    label="Contact Support"
                    onClick={() => {
                        window.open(
                            'https://memex.garden/chatSupport',
                            '_blank',
                        )
                    }}
                    type="secondary"
                    size="small"
                />
            </StyledErrorBox>
        </OverlayModals>
    )
}
