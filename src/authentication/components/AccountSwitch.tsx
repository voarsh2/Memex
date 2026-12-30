import * as React from 'react'
import styled from 'styled-components'
import SettingSection from '@worldbrain/memex-common/ts/common-ui/components/setting-section'
import { serverSync } from 'src/util/remote-functions-background'
import { PrimaryAction } from '@worldbrain/memex-common/ts/common-ui/components/PrimaryAction'
import type {
    AccountSwitchChoice,
    ServerSyncStatus,
} from 'src/sync/server/remote'
import { invalidatePageVersionAvailability } from 'src/page-versions/usePageVersionAvailability'

interface State {
    status?: ServerSyncStatus
    confirming?: boolean
    working?: boolean
    error?: string
}

/** Shown after signing in to a different account on a device with data */
export default class AccountSwitch extends React.Component<
    /** What to show while there is nothing to choose */
    { fallback?: React.ReactNode },
    State
> {
    state: State = {}
    private isMounted = false

    async componentDidMount() {
        this.isMounted = true
        await this.refresh()
    }

    componentWillUnmount() {
        this.isMounted = false
    }

    private async refresh() {
        try {
            const status = await serverSync.getServerSyncStatus()
            if (this.isMounted) {
                this.setState({ status, error: undefined })
            }
        } catch (error) {
            if (this.isMounted) {
                this.setState({
                    error:
                        error instanceof Error ? error.message : String(error),
                })
            }
        }
    }

    private choose = async (choice: AccountSwitchChoice) => {
        if (!this.isMounted) {
            return
        }
        this.setState({ working: true, error: undefined })
        try {
            await serverSync.resolveAccountSwitch(choice)
            // The same remote object can survive an account hand-off; do not
            // let a short-lived availability result from the old account leak
            // into page-copy controls.
            invalidatePageVersionAvailability()
            await this.refresh()
        } catch (error) {
            if (this.isMounted) {
                this.setState({
                    error:
                        error instanceof Error ? error.message : String(error),
                })
            }
        } finally {
            if (this.isMounted) {
                this.setState({ working: false })
            }
        }
    }

    render() {
        const { status, confirming, working, error } = this.state
        if (!status?.otherAccount) {
            return (
                <>
                    {error && <Warning>{error}</Warning>}
                    {this.props.fallback}
                </>
            )
        }
        const previous = status.otherAccount.email ?? 'another account'
        const current = status.email ?? 'this account'
        // TODO(account-switch): say what each choice will do. What is on this
        // device is the user's library, but "Add" copies all of it, including
        // what was downloaded from the previous account, over anything the
        // same in the new one. Say how many pages, and put the other choice
        // first.
        return (
            <SettingSection
                icon={'warning'}
                title={'This device has data from ' + previous}
                description={`Nothing is synced with ${current} until you choose.`}
            >
                <Row>
                    <PrimaryAction
                        type="forth"
                        size="medium"
                        disabled={working}
                        label={`Add this device's data to ${current}`}
                        onClick={() => this.choose('add')}
                    />
                    <PrimaryAction
                        type="forth"
                        size="medium"
                        disabled={working}
                        label={
                            confirming
                                ? 'Yes, clear this device'
                                : 'Start fresh from the account'
                        }
                        onClick={() =>
                            confirming
                                ? this.choose('replace')
                                : this.setState({ confirming: true })
                        }
                    />
                    {confirming && (
                        <PrimaryAction
                            type="tertiary"
                            size="medium"
                            disabled={working}
                            label="Cancel"
                            onClick={() => this.setState({ confirming: false })}
                        />
                    )}
                </Row>
                {confirming && (
                    <Warning>
                        This removes everything Memex holds on this device.
                        Anything {previous} never synced is permanently lost.
                        The extension then restarts.
                    </Warning>
                )}
                {error && <Warning>{error}</Warning>}
            </SettingSection>
        )
    }
}

const Row = styled.div`
    display: flex;
    flex-wrap: wrap;
    grid-gap: 10px;
`
const Warning = styled.div`
    color: ${(props) => props.theme.colors.warning};
    margin-top: 10px;
    font-size: 14px;
`
