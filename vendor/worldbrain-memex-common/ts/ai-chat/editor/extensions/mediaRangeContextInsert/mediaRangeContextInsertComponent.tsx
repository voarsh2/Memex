import { NodeViewWrapper } from '@tiptap/react'
import React from 'react'
import styled from 'styled-components'
import Icon from '../../../../common-ui/components/icon'

export default (props) => {
    const removeContextNode = () => {
        props.deleteNode()
    }

    const formatTime = (totalSeconds) => {
        const hours = Math.floor(totalSeconds / 3600)
        const minutes = Math.floor((totalSeconds % 3600) / 60)
        const seconds = Math.floor(totalSeconds % 60)

        const paddedHours = hours.toString().padStart(2, '0')
        const paddedMinutes = minutes.toString().padStart(2, '0')
        const paddedSeconds = seconds.toString().padStart(2, '0')

        return `${paddedHours}:${paddedMinutes}:${paddedSeconds}`
    }

    const fromTime = formatTime(props.node.attrs.from)
    const toTime = formatTime(props.node.attrs.to)

    return (
        <NodeViewWrapper
            url={props.node.attrs.url}
            from={props.node.attrs.from}
            to={props.node.attrs.to}
            className="mediarange-context-insert"
        >
            <ContextContainer>
                <Icon
                    icon="play"
                    heightAndWidth="20px"
                    color="greyScale5"
                    hoverOff
                />
                <ContextTitle>{fromTime}</ContextTitle>
                <Icon
                    icon="longArrowRight"
                    heightAndWidth="20px"
                    color="greyScale6"
                    hoverOff
                />
                <ContextTitle>{toTime}</ContextTitle>
                <RemoveContextButton>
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
