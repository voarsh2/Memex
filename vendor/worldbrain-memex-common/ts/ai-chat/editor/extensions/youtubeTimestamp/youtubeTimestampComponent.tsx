import { NodeViewWrapper } from '@tiptap/react'
import React from 'react'
import styled from 'styled-components'
import Icon from '../../../../common-ui/components/icon'
import { interceptLinks } from '../../../../common-ui/utils/interceptVideoLinks'

export default (props) => {
    return (
        <NodeViewWrapper
            url={props.node.attrs.url}
            className="mediarange-context-insert"
        >
            <LinkContainer
                onClick={() => {
                    interceptLinks(
                        props.node.attrs.url,
                        'in-page',
                        props.getYouTubePlayer,
                    )
                }}
            >
                {props.node.attrs.timestamp}
            </LinkContainer>
        </NodeViewWrapper>
    )
}

const LinkContainer = styled.span`
    display: flex;
    flex-direction: row;
    align-items: center;
    padding: 2px 4x;
    border-radius: 8px;
    background: ${(props) => props.theme.colors.greyScale3};
`

const ContextTitle = styled.div`
    font-size: 14px;
    color: ${(props) => props.theme.colors.greyScale7};
    font-weight: 500;
    user-select: none;
`

const ContextSubTitle = styled.div`
    font-size: 14px;
    color: ${(props) => props.theme.colors.greyScale6};
    font-weight: 400;
    user-select: none;
`

const RemoveContextButton = styled.div`
    display: flex;
    position: absolute;
    right: 5px;
`
