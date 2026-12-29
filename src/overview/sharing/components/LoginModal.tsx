import React from 'react'
import styled from 'styled-components'

import { ContentScriptsInterface } from 'src/content-scripts/background/types'
import Modal, { Props as ModalProps } from 'src/common-ui/components/Modal'
import { runInBackground } from 'src/util/webextensionRPC'
import { ContentSharingInterface } from 'src/content-sharing/background/types'
import { AuthRemoteFunctionsInterface } from 'src/authentication/background/types'
import AuthDialog from 'src/authentication/components/AuthDialog'
import { getWebLoginUrl } from 'src/authentication/web-login'
import { SERVER_SYNC_STORAGE_KEY } from '@worldbrain/memex-common/ts/sync-server/store'
import { PrimaryAction } from '@worldbrain/memex-common/ts/common-ui/components/PrimaryAction'

export interface Props extends Pick<
    ModalProps,
    'onClose' | 'requiresExplicitStyles' | 'ignoreReactPortal'
> {
    contentScriptBG?: ContentScriptsInterface<'caller'>
    contentSharingBG?: ContentSharingInterface
    authBG?: AuthRemoteFunctionsInterface
    routeToLoginBtn?: boolean
    onSuccess?(isNewUser?: boolean): void
    onFail?(): void
    redirectTo?: string
    browserAPIs: typeof chrome
}

export default class LoginModal extends React.PureComponent<Props> {
    static defaultProps: Pick<
        Props,
        'contentScriptBG' | 'contentSharingBG' | 'authBG'
    > = {
        contentSharingBG: runInBackground(),
        contentScriptBG: runInBackground(),
        authBG: runInBackground(),
    }

    async componentDidMount() {
        // With a web app there is nothing to fill in here
        if (await getWebLoginUrl()) {
            this.awaitWebLogin()
            this.handleGoToClick()
            this.props.onClose?.({} as any)
        }
    }

    /** Signing in happens in another tab, after this has closed */
    private awaitWebLogin() {
        const { onChanged } = this.props.browserAPIs.storage
        const listener = (
            changes: { [key: string]: chrome.storage.StorageChange },
            area: string,
        ) => {
            const change = changes[SERVER_SYNC_STORAGE_KEY]
            if (area === 'local' && change?.newValue?.session) {
                onChanged.removeListener(listener)
                this.props.onSuccess?.()
            }
        }
        onChanged.addListener(listener)
    }

    private handleLoginSuccess = async () => {
        this.props.onSuccess?.()
        this.props.onClose?.({} as any)
        await this.props.authBG.refreshUserInfo()
        this.props.contentSharingBG.executePendingActions()
    }

    private handleGoToClick = () => {
        this.props.contentScriptBG.openAuthSettings()
    }

    render() {
        return (
            <Modal {...this.props}>
                {this.props.routeToLoginBtn ? (
                    <>
                        <TitleText>Login or Sign up</TitleText>
                        <PrimaryAction
                            onClick={this.handleGoToClick}
                            label={'Next'}
                            type="primary"
                            size="medium"
                        />
                    </>
                ) : (
                    <>
                        <TitleText>Login or Sign up</TitleText>
                        <AuthDialog
                            browserAPIs={this.props.browserAPIs}
                            onAuth={() => this.handleLoginSuccess()}
                        />
                    </>
                )}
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
