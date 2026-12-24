import React, { PureComponent } from 'react'
import styled from 'styled-components'
import LoadingIndicator from './loading-indicator'

export interface Props {
    className?: string
    size?: number
    width?: string
    height?: string
}

class LoadingBlock extends PureComponent<Props> {
    render() {
        const { size, className, width, height } = this.props
        return (
            <LoadingContainer width={width} height={height}>
                <LoadingIndicator size={size} />
            </LoadingContainer>
        )
    }
}

const LoadingContainer = styled.div<{ width?: string; height?: string }>`
    display: flex;
    justify-content: center;
    align-items: center;
    width: ${(props) => props.width || '100%'};
    height: ${(props) => props.height || '100%'};
`

export default LoadingBlock
