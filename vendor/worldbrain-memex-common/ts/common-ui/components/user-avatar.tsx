import React from 'react'
import styled from 'styled-components'
import LoadingIndicator from './loading-indicator'
import { User } from '../../web-interface/types/users'

const AVATAR_RADIUS = '15px'

const StyledUserAvatar = styled.div<{ loading?: boolean }>`
    width: calc(${AVATAR_RADIUS} * 2);
    height: calc(${AVATAR_RADIUS} * 2);
    border-radius: ${AVATAR_RADIUS};
    background: white;
    color: ${(props) => props.theme.colors.prime1};
    text-align: center;
    line-height: calc(${AVATAR_RADIUS} * 2);
    display: flex;
    align-items: center;
    justify-content: center;
    text-align: center;
    vertical-align: middle;
    font-size: 20px;
    font-weight: 600;
    user-select: none;
    overflow: hidden;
`

const StyledImage = styled.img`
    width: 100%;
    height: 100%;
    object-fit: cover;
`

export default function UserAvatar(props: {
    profileImageUrl?: string | null
    userName?: string | null
    loading?: boolean
}) {
    return (
        <StyledUserAvatar>
            {!props.loading ? (
                props.profileImageUrl ? (
                    <StyledImage
                        src={props.profileImageUrl}
                        alt={props.userName}
                    />
                ) : (
                    props.userName?.charAt?.(0) ?? ''
                )
            ) : (
                <LoadingIndicator />
            )}
        </StyledUserAvatar>
    )
}
