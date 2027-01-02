import type { JSX } from 'react'
import React, { HTMLProps } from 'react'
import styled, { css, keyframes } from 'styled-components'
import Margin from '../components/Margin'
import CreationInfo, { CreationInfoProps } from './creation-info'
import { ColorThemeKeys, IconKeys } from '../styles/types'
import { TooltipBox } from './tooltip-box'
import Icon from './icon'
import LoadingIndicator from './loading-indicator'

const Bottom = styled.div<{ variant: string; borderTop: boolean }>`
    flex-direction: row;
    justify-content: space-between;
    align-items: center;
    white-space: nowrap;
    width: fill-available;
    display: flex;
    overflow: hidden;
    padding: 2px 5px;
    box-sizing: border-box;

    ${(props) =>
        props.borderTop === false &&
        css`
            border-top: unset;
        `}

    @media (max-width: 480px) {
        align-items: stretch;
        white-space: normal;
        overflow: visible;
        padding: 6px 8px;
    }
`

const Actions = styled.div`
    display: flex;
    align-items: center;
    justify-content: space-between;
    grid-gap: 3px;
    user-select: none;
    width: fill-available;

    @media (max-width: 480px) {
        width: 100%;
        flex-wrap: wrap;
        align-items: stretch;
        justify-content: flex-start;
        gap: 6px;
    }
`

const ActionNode = styled.div`
    position: relative;
    display: flex;
    height: 20px !important;
    display: flex;
    align-items: center;
    justify-content: center;
    user-select: none;
    width: fit-content;
    min-width: 30px;

    @media (max-width: 480px) {
        min-height: 40px;
        height: auto !important;
    }
`

export type AllowedDivProps = Pick<
    HTMLProps<HTMLDivElement>,
    | 'onMouseLeave'
    | 'onMouseEnter'
    | 'onMouseOver'
    | 'onDragStart'
    | 'onDragEnd'
    | 'id'
>

export type ItemBoxBottomAction =
    | {
          key: string
          image?: IconKeys | null | undefined
          imageColor?: ColorThemeKeys
          buttonRef?: React.RefObject<HTMLDivElement>
          isDisabled?: boolean
          onMouseUp?: React.MouseEventHandler<HTMLDivElement>
          onMouseDown?: React.MouseEventHandler<HTMLDivElement>
          tooltipText?: JSX.Element | string
          onClick?: React.MouseEventHandler<HTMLDivElement>
          ButtonText?: string | number | React.ReactNode
          iconSize?: string
          componentToOpen?: JSX.Element | null
          active?: boolean
          isLoading?: boolean
          showKeyShortcut?: string
          rightSideItem?: JSX.Element
          leftSideItem?: JSX.Element
      }
    | {
          node: React.ReactNode
          key: string
      }
    | null
    | false
    | undefined

export interface ItemBoxBottomProps {
    creationInfo: CreationInfoProps
    replyCount?: number
    firstDivProps?: AllowedDivProps
    actions?: Array<ItemBoxBottomAction>
    spacesButton?: Array<ItemBoxBottomAction>
    renderCreationInfo?: (props: {
        children: React.ReactNode
    }) => React.ReactNode
    variant?: string
    profilePopup?: any
    borderTop?: boolean
    getRootElement: () => HTMLElement
    inPageMode?: boolean
}

class ItemBoxBottom extends React.Component<ItemBoxBottomProps> {
    state = { dontShowOtherTooltips: false }
    render() {
        const {
            borderTop,
            variant,
            firstDivProps,
            spacesButton,
            actions,
            renderCreationInfo,
            creationInfo,
            getRootElement,
        } = this.props

        return (
            <Bottom
                borderTop={borderTop}
                variant={variant}
                {...(firstDivProps ?? {})}
            >
                <Actions>
                    {actions?.map?.(
                        (actionProps, i) =>
                            actionProps &&
                            ('node' in actionProps ? (
                                <Margin key={actionProps.key} left="5px">
                                    <ActionNode>{actionProps.node}</ActionNode>
                                </Margin>
                            ) : (
                                <ButtonBox
                                    key={actionProps.key}
                                    data-testid={actionProps.key}
                                >
                                    <TooltipBox
                                        tooltipText={
                                            actionProps.tooltipText &&
                                            actionProps.tooltipText
                                        }
                                        placement={'bottom'}
                                        getPortalRoot={getRootElement}
                                        hideTooltip={
                                            this.state.dontShowOtherTooltips
                                        }
                                    >
                                        <FooterButton
                                            active={actionProps.active}
                                            ref={actionProps.buttonRef}
                                            onMouseUp={actionProps.onMouseUp}
                                            onMouseDown={
                                                actionProps.onMouseDown
                                            }
                                            onClick={
                                                actionProps.isLoading ? undefined : actionProps.onClick
                                            }
                                            inPageMode={this.props.inPageMode}
                                            noAction={!actionProps.onClick}
                                        >
                                            <SideItemBox
                                                onMouseEnter={() => {
                                                    this.setState({
                                                        dontShowOtherTooltips: true,
                                                    })
                                                }}
                                                onMouseLeave={() => {
                                                    this.setState({
                                                        dontShowOtherTooltips: false,
                                                    })
                                                }}
                                                placement={'left'}
                                            >
                                                {actionProps.leftSideItem &&
                                                    actionProps.leftSideItem}
                                            </SideItemBox>

                                            {actionProps.isLoading ? (
                                                <LoadingBox>
                                                    <LoadingIndicator
                                                        size={14}
                                                    />
                                                </LoadingBox>
                                            ) : (
                                                actionProps.image && (
                                                    <Icon
                                                        icon={
                                                            actionProps?.image
                                                        }
                                                        hoverOff
                                                        heightAndWidth={
                                                            actionProps?.iconSize ??
                                                            '16px'
                                                        }
                                                        color={
                                                            actionProps.imageColor ??
                                                            'greyScale5'
                                                        }
                                                    />
                                                )
                                            )}
                                            <ButtonTextContainer>
                                                {actionProps.ButtonText &&
                                                    actionProps.ButtonText}
                                                <KeyShortcut
                                                    isVisible={
                                                        !!actionProps.showKeyShortcut
                                                    }
                                                >
                                                    {
                                                        actionProps.showKeyShortcut
                                                    }
                                                </KeyShortcut>
                                            </ButtonTextContainer>
                                            <SideItemBox
                                                onMouseEnter={() => {
                                                    this.setState({
                                                        dontShowOtherTooltips: true,
                                                    })
                                                }}
                                                onMouseLeave={() => {
                                                    this.setState({
                                                        dontShowOtherTooltips: false,
                                                    })
                                                }}
                                                placement={'right'}
                                            >
                                                {actionProps.rightSideItem &&
                                                    actionProps.rightSideItem}
                                            </SideItemBox>
                                        </FooterButton>
                                    </TooltipBox>
                                </ButtonBox>
                            )),
                    )}
                </Actions>
            </Bottom>
        )
    }
}

export default ItemBoxBottom

const ButtonTextContainer = styled.div`
    display: flex;
    align-items: center;
    justify-content: center;
    position: relative;
`

const slideIn = keyframes`
  0% {
    transform: translateX(-50%);
    opacity: 0;
  }
  100% {
    transform: translateX(0);
    opacity: 1;
  }
`

const slideOut = keyframes`
  0% {
    transform: translateX(0);
    opacity: 1;
  }
  100% {
    transform: translateX(-100%);
    opacity: 0;
  }
`

const KeyShortcut = styled.div<{ isVisible: boolean }>`
    position: absolute;
    right: -20px;
    color: ${(props) => props.theme.colors.greyScale6};
    font-size: 14px;
    animation: ${(props) =>
        props.isVisible
            ? css`
                  ${slideIn} 0.3s ease-in-out forwards
              `
            : css`
                  ${slideOut} 0.3s ease-in-out forwards
              `};
`

const FooterButton = styled.div<{
    active: boolean
    inPageMode?: boolean
    noAction?: boolean
}>`
    height: 30px;
    width: fill-available;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    border-radius: 5px;
    position: relative;
    padding: 0 3px;
    box-sizing: border-box;
    &:hover {
        background-color: ${(props) =>
            !props.noAction && props.theme.colors.greyScale3}58;
    }
    color: ${(props) =>
        props.color
            ? props.theme.colors[props.color]
            : props.theme.colors.greyScale4};

    ${(
        { active }, // Destructure width here
    ) =>
        active &&
        css`
            background-color: ${(props) => props.theme.colors.greyScale1};
        `}

    ${(props) =>
        props.inPageMode &&
        css`
            color: ${props.color
                ? props.theme.colors[props.color]
                : props.theme.colors.greyScale5};
            &:hover {
                background-color: ${(props) => props.theme.colors.greyScale3}58;
                backdrop-filter: unset;
            }
            & * {
                color: props.theme.colors.greyScale5;
            }
        `}

    @media (max-width: 480px) {
        width: 100%;
        min-height: 40px;
        height: auto;
        padding: 7px 8px;
        white-space: normal;
        text-align: center;

        ${ButtonTextContainer} {
            min-width: 0;
            white-space: normal;
            overflow-wrap: anywhere;
        }
    }
`

const ButtonBox = styled.div`
    flex: 1;
    font-size: 14px;
    height: fill-available;
    height: -moz-available;

    @media (max-width: 480px) {
        flex: 1 1 calc(50% - 3px);
        min-width: 0;
        max-width: calc(50% - 3px);
        height: auto;
    }
`

const SideItemBox = styled.div<{
    placement: 'left' | 'right'
}>`
    position: absolute;
    left: 5px;
    z-index: 1000;
    ${(props) =>
        props.placement === 'right' &&
        css`
            right: 5px;
            left: unset;
        `}
`
const LoadingBox = styled.div`
    height: fit-content;
    width: fit-content;
    margin-right: 7px;
`
