import React, {
    PureComponent,
    MouseEventHandler,
    KeyboardEventHandler,
} from 'react'
import styled from 'styled-components'

import Overlay, { Props as OverlayProps } from './Overlay'
import Icon from '@worldbrain/memex-common/ts/common-ui/components/icon'
import * as icons from 'src/common-ui/components/design-library/icons'

export interface Props extends Omit<OverlayProps, 'onClick'> {
    ignoreClickOutside?: boolean
    onClose?: any
    rootEl?: string
}

class Modal extends PureComponent<Props> {
    render() {
        const { onClose } = this.props
        // Nothing else is passed to the page element: callers hand over their
        // own props, service handles among them, which can't be written there.
        // Only the cross closes, or any click inside would
        return (
            <Container>
                {onClose && (
                    <CloseContainer>
                        <Icon
                            filePath={icons.removeX}
                            heightAndWidth="22px"
                            onClick={onClose}
                        />
                    </CloseContainer>
                )}
                <Content>{this.props.children}</Content>
            </Container>
        )
    }
}

export default Modal

const Container = styled.div`
    border-radius: 10px;
    background: ${(props) => props.theme.colors.greyScale1};
    border: 1px solid ${(props) => props.theme.colors.greyScale3};
    padding: 20px;
    min-width: 500px;
    min-height: 200px;
`

export const CloseButtonImg = styled.img`
    height: 100%;
    width: 100%;
`

export const CloseContainer = styled.div`
    position: absolute;
    top: 15px;
    right: 15px;
    cursor: pointer;
    border: none;
    outline: none;
    background: none;
`

export const Content = styled.div`
    display: flex;
    flex-direction: column;
    justify-content: center;
    font-size: 13.5px;
    min-height: 100%;
    height: 100%;
    align-items: center;
    padding: 50px;
`
