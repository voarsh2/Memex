import React from 'react'
import Logic from './logic'
import {
    ImagePreviewModalEvent,
    ImagePreviewModalDependencies,
    ImagePreviewModalState,
} from './types'
import { UIElement } from 'ui-logic-react/ts'
import { OverlayModals } from '../components/overlay-modals'
import styled from 'styled-components'

export default class ImagePreviewModal extends UIElement<
    ImagePreviewModalDependencies,
    ImagePreviewModalState,
    ImagePreviewModalEvent
> {
    constructor(props: ImagePreviewModalDependencies) {
        super(props, { logic: new Logic(props) })
    }

    async componentDidMount(): Promise<void> {
        super.componentDidMount()
    }

    componentDidUpdate(prevProps) {}

    async componentWillUnmount(): Promise<void> {
        super.componentWillUnmount()
    }

    render() {
        return (
            <OverlayModals
                getPortalRoot={this.props.getRootElement}
                blockedBackground
                closeComponent={this.props.closeModal}
                mode={'image-preview'}
                positioning="centerCenter"
            >
                <ImageModalContainer>
                    <Image src={this.props.imageSource} />
                </ImageModalContainer>
            </OverlayModals>
        )
    }
}

const ImageModalContainer = styled.div`
    position: relative;
    width: 100%;
    height: 100%;
    background-color: ${(props) =>
        props.theme.variant === 'dark'
            ? props.theme.colors.black
            : props.theme.colors.white};
    border-radius: 5px;
    padding: 30px;
    box-sizing: border-box;
`
const Image = styled.img`
    max-width: 100%;
    height: auto;
    display: block;
    margin: 0 auto;
    object-fit: contain;
`
