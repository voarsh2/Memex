import React from 'react'
import styled from 'styled-components'
import SettingSection from '@worldbrain/memex-common/ts/common-ui/components/setting-section'
import { serverSync } from 'src/util/remote-functions-background'
import { PrimaryAction } from '@worldbrain/memex-common/ts/common-ui/components/PrimaryAction'
import type {
    AccountSwitchChoice,
    ServerSyncStatus,
} from 'src/sync/server/remote'

interface State {
    status?: ServerSyncStatus
    confirming?: boolean
    working?: boolean
}

/** Shown after signing in to a different account on a device with data */
export default class AccountSwitch extends React.Component<
    /** What to show while there is nothing to choose */
    { fallback?: React.ReactNode },
    State
> {
    state: State = {}

    async componentDidMount() {
        await this.refresh()
    }

    private async refresh() {
        this.setState({ status: await serverSync.getServerSyncStatus() })
    }

    private choose = async (choice: AccountSwitchChoice) => {
        this.setState({ working: true })
        await serverSync.resolveAccountSwitch(choice)
        await this.refresh()
        this.setState({ working: false })
    }

    render() {
        const { status, confirming, working } = this.state
        if (!status?.otherAccount) {
            return <>{this.props.fallback}</>
        }
        const previous = status.otherAccount.email ?? 'another account'
        return (
            <SettingSection
                icon={'warning'}
                title={'This device has data from ' + previous}
                description={
                    'Nothing is synced with ' +
                    status.email +
                    ' until you choose.'
                }
            >
                <Row>
                    <PrimaryAction
                        type="forth"
                        size="medium"
                        disabled={working}
                        label={`Add this device's data to ${status.email}`}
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
                </Row>
                {confirming && (
                    <Warning>
                        This removes everything Memex holds on this device.
                        Anything {previous} never synced is permanently lost.
                        The extension then restarts.
                    </Warning>
                )}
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
