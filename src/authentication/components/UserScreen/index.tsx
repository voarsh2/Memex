import * as React from 'react'
import AccountInfo from 'src/authentication/components/AccountInfo'
import AccountSwitch from 'src/authentication/components/AccountSwitch'
import AuthDialog from 'src/authentication/components/AuthDialog'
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
        await super.componentDidMount()
    }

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
                        <div>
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
                                        this.processEvent('setAuthDialogMode', {
                                            mode,
                                        })
                                    }}
                                    browserAPIs={chrome}
                                />
                            </SettingSection>
                        </div>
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
                        </>
                    )}
                </>
            )
        )
    }
}
