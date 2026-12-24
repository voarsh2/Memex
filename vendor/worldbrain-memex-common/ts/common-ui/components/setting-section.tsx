import React from 'react'
import styled, { css } from 'styled-components'
import IconBox from './icon-box'
import Icon from './icon'
import { IconKeys } from '../styles/types'

export interface Props {
    title: string
    description?: string | React.ReactNode
    icon: IconKeys
    originalImage?: boolean
}

export default function SettingSection(
    props: Props & {
        children: React.ReactNode
    },
) {
    return (
        <SettingSectionContainer>
            <SettingsHeaderArea>
                <IconBox heightAndWidth={'60px'} background={'light'}>
                    <Icon
                        filePath={props.icon}
                        heightAndWidth="34px"
                        color="prime1"
                        hoverOff
                        originalImage={props.originalImage}
                    />
                </IconBox>
                <SettingsTitleBox>
                    <SectionTitle>{props.title}</SectionTitle>
                    <Description>{props.description}</Description>
                </SettingsTitleBox>
            </SettingsHeaderArea>
            {props.children}
        </SettingSectionContainer>
    )
}

const SettingSectionContainer = styled.div`
    display: flex;
    background: ${(props) =>
        props.theme.variant === 'dark'
            ? props.theme.colors.greyScale1
            : props.theme.colors.greyScale0_5};
    border-radius: 10px;
    padding: 30px;
    margin-bottom: 30px;
    flex-direction: column;
    position: relative;

    & * a {
        color: ${(props) => props.theme.colors.prime1};
    }
`

const SettingsHeaderArea = styled.div`
    display: flex;
    align-items: center;
    grid-gap: 25px;
    margin-bottom: 30px;
`

const SettingsTitleBox = styled.div`
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    grid-gap: 5px;
    flex: 1;
`

const SectionTitle = styled.div`
    color: ${(props) => props.theme.colors.white};
    font-size: 20px;
    font-weight: bold;
`

const Description = styled.div`
    color: ${(props) =>
        props.theme.variant === 'dark'
            ? props.theme.colors.greyScale7
            : props.theme.colors.greyScale6};
    font-size: 14px;
    font-weight: 300;
`
