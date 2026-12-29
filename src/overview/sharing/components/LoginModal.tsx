import React from 'react'
import styled from 'styled-components'

import { ContentScriptsInterface } from 'src/content-scripts/background/types'
import Modal, { Props as ModalProps } from 'src/common-ui/components/Modal'
import { runInBackground } from 'src/util/webextensionRPC'
import { PrimaryAction } from '@worldbrain/memex-common/ts/common-ui/components/PrimaryAction'

export interface Props extends Pick<
    ModalProps,
    'onClose' | 'requiresExplicitStyles' | 'ignoreReactPortal'
> {
    contentScriptBG?: ContentScriptsInterface<'caller'>
}

/** Signing in has one place, the account page: this only leads there */
export default class LoginModal extends React.PureComponent<Props> {
    static defaultProps: Pick<Props, 'contentScriptBG'> = {
        contentScriptBG: runInBackground(),
    }

    private handleGoToClick = () => {
        this.props.contentScriptBG.openAuthSettings()
        this.props.onClose?.(undefined)
    }

    render() {
        return (
            <Modal {...this.props}>
                <TitleText>Login or Sign up</TitleText>
                <PrimaryAction
                    onClick={this.handleGoToClick}
                    label={'Next'}
                    type="primary"
                    size="medium"
                />
            </Modal>
        )
    }
}

const TitleText = styled.div`
    font-family: ${(props) => props.theme.fonts.primary};
    background: ${(props) => props.theme.colors.headerGradient};
    font-size: 26px;
    font-weight: bold;
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;

    padding-bottom: 30px;
`
