import { NodeViewWrapper } from '@tiptap/react'
import React from 'react'
import styled from 'styled-components'
import Icon from '../../../../common-ui/components/icon'
import CheckboxWithoutInput from '../../../../common-ui/components/CheckBoxWithoutInput'
import { TooltipBox } from '../../../../common-ui/components/tooltip-box'

export default (props) => {
    const removeContextNode = () => {
        props.deleteNode()
    }

    const toggleLocal = async () => {
        props.updateAttributes({
            isLocalFetchEnabled: !props.node.attrs.isLocalFetchEnabled,
        })
        await props.node.attrs.setLocalFetchSetting()
    }

    return (
        <NodeViewWrapper
            pageUrl={props.node.attrs.pageUrl}
            className="page-context-insert"
        >
            <ContextContainer>
                <TitleSection>
                    <ContextTitle>Context</ContextTitle>
                    <ContextSubTitle>Current page</ContextSubTitle>
                </TitleSection>
                {props.node.attrs.isLocalFetchEnabled != null &&
                    props.node.attrs.getRootElement != null &&
                    !props.node.attrs.readOnly &&
                    !props.node.attrs.omitLocalFetch && (
                        <TooltipBox
                            placement="bottom"
                            tooltipText={
                                <span>
                                    Fetch local context.
                                    <br /> Useful if you're behind paywalls
                                </span>
                            }
                            getPortalRoot={
                                props.node.attrs.getRootElement ?? null
                            }
                        >
                            <CheckboxWithoutInput
                                label="Fetch Local"
                                isChecked={props.node.attrs.isLocalFetchEnabled}
                                onClick={
                                    !props.node.attrs.readOnly
                                        ? toggleLocal
                                        : null
                                }
                                checkBoxColor={'greyScale4'}
                                size={16}
                            />
                        </TooltipBox>
                    )}
                <RemoveContextButton className={'remove-context-button'}>
                    <Icon
                        onClick={removeContextNode}
                        icon="removeX"
                        heightAndWidth="20px"
                        color="greyScale5"
                    />
                </RemoveContextButton>
            </ContextContainer>
        </NodeViewWrapper>
    )
}

const ContextContainer = styled.div`
    display: flex;
    flex-direction: row;
    align-items: center;
    padding: 5px 10px;
    border-radius: 8px;
    background: ${(props) => props.theme.colors.greyScale3};
    grid-gap: 10px;
    position: relative;
    user-select: none;

    & * {
        user-select: none;
    }
`

const TitleSection = styled.div`
    display: flex;
    align-items: center;
    margin-right: 15px;
    grid-gap: 5px;
`

const ContextTitle = styled.div`
    font-size: 14px;
    color: ${(props) =>
        props.theme.variant === 'dark'
            ? props.theme.colors.greyScale7
            : props.theme.colors.greyScale5};
    font-weight: 500;
    user-select: none;
    white-space: nowrap;
`

const ContextSubTitle = styled.div`
    font-size: 14px;
    color: ${(props) => props.theme.colors.greyScale6};
    font-weight: 400;
    user-select: none;
    white-space: nowrap;
`

const RemoveContextButton = styled.div`
    display: flex;
    position: absolute;
    right: 5px;
`
