import { NodeViewContent, NodeViewWrapper } from '@tiptap/react'
import React from 'react'
import styled from 'styled-components'

export default (props) => {
    return (
        <NodeViewWrapper className="highlight-context-insert">
            <HighlightSection>
                <Highlightbar />
                <HighlightEditContainer>
                    <NodeViewContent />
                </HighlightEditContainer>
            </HighlightSection>
        </NodeViewWrapper>
    )
}

const HighlightSection = styled.div`
    display: flex;
    margin-top: 5px;
    margin-bottom: 10px;
`

const HighlightEditContainer = styled.div`
    width: fill-available;
    position: relative;
`

const Highlightbar = styled.div`
    background: ${(props) => props.theme.colors.prime1};
    border-radius: 2px;
    width: 5px;
    margin: 0px 10px 0px 0px;
    cursor: pointer;
`
