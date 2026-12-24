import React from 'react'
import styled, { css } from 'styled-components'
import { User } from '../../web-interface/types/users'
import { ViewportBreakpoint } from '../styles/types'
import Icon from '../components/icon'
import { formatTimestamp } from '../../utils/date-time'
import { PrimaryAction } from '../../common-ui/components/PrimaryAction'
import UserAvatar from './user-avatar'
import LoadingIndicator from './loading-indicator'

const StyledCreationInfo = styled.div<{
    width?: string
}>`
    display: flex;
    flex-direction: row;
    align-items: center;
    justify-content: flex-start;
    width: ${(props) => props.width ?? '100%'};
    white-space: nowrap;
    text-overflow: ellipsis;
    height: 30px;
`

const AvatarHolder = styled.div`
    margin-right: 8px;
    display: flex;
    flex-direction: column;
    justify-content: center;
`
const LoadingIndicatorHolder = styled.div`
    display: flex;
    flex-direction: column;
    justify-content: center;
    padding: 4px;
`

const Details = styled.div<{
    viewportBreakpoint: ViewportBreakpoint
}>`
    flex-direction: row;
    align-items: center;
    justify-content: flex-start;
    color: ${(props) => props.theme.colors.greyScale2};
    white-space: nowrap;
    display: flex;
    overflow: hidden;
    width: fit-content;
    width: -moz-available;
    justify-content: space-between;
    padding-right: 10px;
    white-space: nowrap;
    text-overflow: ellipsis;
    width: 100%;

    ${(props) =>
        props.viewportBreakpoint === 'mobile' &&
        css`
            flex-direction: column;
            align-items: flex-start;
            grid-gap: 3px;
            height: fit-content;
        `}
`

const Creator = styled.div`
    font-weight: 500;
    color: ${(props) => props.theme.colors.greyScale2};
    font-size: 13px;
    display: flex;
    flex-direction: row;
    align-items: center;
    cursor: pointer;
    max-width: 250px;
    grid-gap: 5px;
`
const CreatorName = styled.div`
    display: flex;
    flex-direction: row;
    align-items: center;
    font-weight: 400;
    letter-spacing: 0.5px;
    cursor: pointer;
    text-overflow: ellipsis;
    overflow: hidden;
    white-space: nowrap;
    color: ${(props) => props.theme.colors.greyScale5};
`

const CreationDate = styled.div`
    font-family: 'Satoshi', sans-serif;
    font-feature-settings: 'pnum' on, 'lnum' on, 'case' on, 'ss03' on, 'ss04' on,
        'liga' off;
    font-weight: 400;
    font-size: 13px;
    color: ${(props) => props.theme.colors.greyScale4};
    overflow: hidden;
    text-overflow: ellipsis;
`

const PlatformIcon = styled.div<{ platform: string }>`
    display: flex;
    flex-direction: row;
    align-items: center;
    justify-content: flex-start;

    ${({ platform }) =>
        platform === 'bsky.social' &&
        css`
            background-image: url('/images/bluesky-logo.svg');
        `}
`

export interface CreationInfoProps {
    createdWhen?: number
    lastEdited?: number
    creatorInfo?: {
        displayName: string
        profileImageUrl?: string
        platforms?: {
            id: string
            platform: string
            handle: string
        }[]
    }
    viewportBreakpoint?: ViewportBreakpoint
    width?: string
}

export default function CreationInfo(props: CreationInfoProps) {
    return (
        <StyledCreationInfo width={props.width}>
            <Details viewportBreakpoint={props.viewportBreakpoint}>
                <CreationDate>
                    {/*{props.lastEdited && <EditedText>Last Edit: </EditedText>}*/}
                    {props.createdWhen || props.lastEdited ? (
                        formatTimestamp(
                            props.lastEdited ?? props.createdWhen,
                            'lll',
                        )
                    ) : (
                        <span>&nbsp;</span>
                    )}
                </CreationDate>
                {props.creatorInfo?.displayName && (
                    <Creator>
                        {props.creatorInfo.profileImageUrl != null && (
                            <AvatarHolder>
                                    <UserAvatar
                                        profileImageUrl={
                                            props.creatorInfo.profileImageUrl
                                        }
                                        userName={props.creatorInfo.displayName}
                                        loading={!props.creatorInfo.displayName}
                                    />
                            </AvatarHolder>
                        )}
                        <CreatorName>
                            {props.creatorInfo?.displayName}
                        </CreatorName>
                        {props.creatorInfo?.platforms?.map((platform) => {
                            let icon = null
                            let linkToOpen = null

                            if (platform.platform === 'bluesky') {
                                icon = 'blueskyLogo'
                                linkToOpen = `https://bsky.app/profile/${platform.handle}`
                            }

                            return (
                                <Icon
                                    icon={icon}
                                    onClick={() =>
                                        window.open(linkToOpen, '_blank')
                                    }
                                    color={'white'}
                                    heightAndWidth={'16px'}
                                    padding={'4px'}
                                />
                            )
                        })}
                    </Creator>
                )}
            </Details>
        </StyledCreationInfo>
    )
}
