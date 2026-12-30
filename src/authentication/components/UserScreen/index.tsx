import styled from 'styled-components'
import * as React from 'react'
import AccountInfo from 'src/authentication/components/AccountInfo'
import AccountSwitch from 'src/authentication/components/AccountSwitch'
import AuthDialog from 'src/authentication/components/AuthDialog'
import ServerSync from 'src/options/settings/components/ServerSync'
import { SERVER_SYNC_STORAGE_KEY } from '@worldbrain/memex-common/ts/sync-server/store'
import type { State, Event, Dependencies } from './types'
import { runInBackground } from 'src/util/webextensionRPC'
import { StatefulUIElement } from 'src/util/ui-logic'
import Logic from './logic'
import SettingSection from '@worldbrain/memex-common/ts/common-ui/components/setting-section'
import { LoadingContainer } from 'src/dashboard-refactor/styled-components'
import LoadingIndicator from '@worldbrain/memex-common/ts/common-ui/components/loading-indicator'
import type { RemoteBGScriptInterface } from 'src/background-script/types'

// interface Props {
//     initiallyShowSubscriptionModal?: boolean
//     refreshUser?: boolean
//     showSubscriptionModal: () => void
// }

export interface Props extends Dependencies {
    refreshUser?: boolean
    getRootElement: () => HTMLElement
    bgScriptBG: RemoteBGScriptInterface<'caller'>
    browserAPIs: typeof chrome
}

export default class UserScreen extends StatefulUIElement<Props, State, Event> {
    static defaultProps: Pick<Props, 'authBG'> = {
        authBG: runInBackground(),
    }

    async componentDidMount() {
        chrome.storage.onChanged.addListener(this.handleServerChange)
        await super.componentDidMount()
    }

    componentWillUnmount() {
        chrome.storage.onChanged.removeListener(this.handleServerChange)
        super.componentWillUnmount()
    }

    /** The web app hands a sign-in over while this page waits */
    private handleServerChange = (
        changes: { [key: string]: chrome.storage.StorageChange },
        area: string,
    ) => {
        const change = area === 'local' && changes[SERVER_SYNC_STORAGE_KEY]
        if (!change) {
            return
        }
        const { oldValue, newValue } = change
        const signedIn = newValue?.session?.userId
        // Without reloading, which would open the web app to log in again
        if (oldValue?.session && !newValue?.session) {
            this.processEvent('signedOut', { server: newValue?.server })
        }
        if (
            (signedIn && signedIn !== oldValue?.session?.userId) ||
            oldValue?.server?.url !== newValue?.server?.url ||
            oldValue?.server?.webUrl !== newValue?.server?.webUrl
        ) {
            window.location.reload()
        }
    }

    // TODO: once there are videos and tutorials again, call this instead of
    // reloading on sign-in, here and in AuthDialog's onAuth. Needs OVERVIEW_URL
    // and ONBOARDING_QUERY_PARAMS, and the marked tab from runOnboarding
    // private handleSignIn() {
    //     const { NEW_USER } = ONBOARDING_QUERY_PARAMS
    //     if (new URLSearchParams(window.location.search).has(NEW_USER)) {
    //         window.location.href = `${OVERVIEW_URL}?${NEW_USER}`
    //     } else {
    //         window.location.reload()
    //     }
    // }

    constructor(props: Props) {
        super(props, new Logic(props))
    }

    getTitle() {
        if (this.state.authDialogMode === 'login') {
            return 'Welcome Back'
        }

        if (this.state.authDialogMode === 'signup') {
            return 'Welcome to Memex'
        }

        if (this.state.authDialogMode === 'resetPassword') {
            return 'Reset your password'
        }

        if (this.state.authDialogMode === 'ConfirmResetPassword') {
            return 'Check your Emails'
        }
    }

    getDescription() {
        if (this.state.authDialogMode === 'login') {
            return 'Login to continue'
        }

        if (this.state.authDialogMode === 'signup') {
            return 'Sign up to get started'
        }

        if (this.state.authDialogMode === 'resetPassword') {
            return 'Enter the email you used to sign up for Memex'
        }

        if (this.state.authDialogMode === 'ConfirmResetPassword') {
            return 'Check your Emails, and your Spam folder'
        }
    }

    getIcon() {
        if (this.state.authDialogMode === 'login') {
            return 'login'
        }

        if (this.state.authDialogMode === 'signup') {
            return 'peopleFine'
        }

        if (this.state.authDialogMode === 'resetPassword') {
            return 'reload'
        }

        if (this.state.authDialogMode === 'ConfirmResetPassword') {
            return 'mail'
        }
    }

    render() {
        return this.state.loadState === 'running' ? (
            <LoadingContainer>
                <LoadingIndicator size={50} />
            </LoadingContainer>
        ) : (
            this.state.loadState === 'success' && (
                <>
                    {this.state.currentUser === null ? (
                        <>
                            <ServerSync />
                            {this.state.server?.webUrl && (
                                // Only as tall as its content: full height
                                // would push it a screen below the server
                                <LoadingContainer height="auto">
                                    <InfoText>
                                        Login via the page that opens or reload
                                        this page to get there again
                                    </InfoText>
                                    <LoadingIndicator size={50} />
                                </LoadingContainer>
                            )}
                            {this.state.server && !this.state.server.webUrl && (
                                <SettingSection
                                    icon={this.getIcon()}
                                    title={this.getTitle()}
                                    description={this.getDescription()}
                                >
                                    <AuthDialog
                                        onAuth={() => {
                                            window.location.reload()
                                        }}
                                        onModeChange={({ mode }) => {
                                            this.processEvent(
                                                'setAuthDialogMode',
                                                { mode },
                                            )
                                        }}
                                        browserAPIs={chrome}
                                    />
                                </SettingSection>
                            )}
                        </>
                    ) : (
                        <>
                            <AccountSwitch />
                            <AccountInfo
                                setAuthMode={(mode) => {
                                    this.processEvent('setAuthDialogMode', {
                                        mode: mode,
                                    })
                                }}
                                getRootElement={this.props.getRootElement}
                                bgScriptBG={this.props.bgScriptBG}
                                browserAPIs={chrome as typeof chrome}
                            />
                            <ServerSync />
                        </>
                    )}
                </>
            )
        )
    }
}

const InfoText = styled.div`
    color: ${(props) => props.theme.colors.greyScale5};
    font-size: 16px;
    font-weight: 300;
`
