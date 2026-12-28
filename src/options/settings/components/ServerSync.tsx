import * as React from 'react'
import styled from 'styled-components'
import { serverSync } from 'src/util/remote-functions-background'
import { PrimaryAction } from '@worldbrain/memex-common/ts/common-ui/components/PrimaryAction'
import SettingSection from '@worldbrain/memex-common/ts/common-ui/components/setting-section'
import TextField from '@worldbrain/memex-common/ts/common-ui/components/text-field'
import AccountSwitch from 'src/authentication/components/AccountSwitch'
import type { ServerSyncStatus } from 'src/sync/server/remote'

interface State {
    status?: ServerSyncStatus
    url: string
    key: string
    webUrl: string
    saving: boolean
    loading: boolean
}

export default class ServerSync extends React.Component<{}, State> {
    state: State = {
        url: '',
        key: '',
        webUrl: '',
        saving: false,
        loading: true,
    }
    private isMounted = false

    async componentDidMount() {
        this.isMounted = true
        try {
            this.show(await serverSync.getServerSyncStatus())
        } catch (error) {
            if (this.isMounted) {
                this.setState({
                    status: {
                        error:
                            error instanceof Error
                                ? error.message
                                : String(error),
                    },
                })
            }
        } finally {
            if (this.isMounted) {
                this.setState({ loading: false })
            }
        }
    }

    componentWillUnmount() {
        this.isMounted = false
    }

    private show(status: ServerSyncStatus) {
        if (!this.isMounted) {
            return
        }
        this.setState((state) => ({
            status,
            url: status.server?.url ?? state.url,
            key: status.server?.key ?? state.key,
            webUrl: status.server?.webUrl ?? state.webUrl,
        }))
    }

    private save = async () => {
        if (!this.isMounted || this.state.saving) {
            return
        }
        let { url, key, webUrl } = this.state
        this.setState({ saving: true })
        try {
            if (webUrl.trim()) {
                const base = webUrl.trim().replace(/\/+$/, '')
                const response = await fetch(`${base}/server.json`)
                if (!response.ok) {
                    throw new Error(
                        `Could not load server settings from ${base}`,
                    )
                }
                const discovered = await response.json()
                if (
                    typeof discovered?.url !== 'string' ||
                    typeof discovered?.key !== 'string' ||
                    !discovered.url ||
                    !discovered.key
                ) {
                    throw new Error(
                        `${base}/server.json did not contain a server URL and publishable key`,
                    )
                }
                url = discovered.url
                key = discovered.key
                this.setState({ url, key, webUrl: base })
            }
            this.show(await serverSync.setSyncServer({ url, key, webUrl }))
        } catch (error) {
            if (this.isMounted) {
                this.setState({
                    status: {
                        ...this.state.status,
                        error:
                            error instanceof Error
                                ? error.message
                                : String(error),
                    },
                })
            }
        } finally {
            if (this.isMounted) {
                this.setState({ saving: false })
            }
        }
    }

    private renderField(field: 'url' | 'key' | 'webUrl', label: string) {
        return (
            <Field>
                {label}
                <TextField
                    id={`server-sync-${field.toLowerCase()}`}
                    value={this.state[field]}
                    // What is saved is still on its way, and would replace
                    // anything typed before it arrives
                    disabled={this.state.loading}
                    onChange={(e) =>
                        this.setState({ [field]: e.target.value } as any)
                    }
                />
            </Field>
        )
    }

    private renderStatus() {
        const { status } = this.state
        if (!status?.server) {
            return null
        }
        if (!status.email) {
            return <Text>Now sign in with “Login to Memex”.</Text>
        }
        return (
            <Text>
                Signed in as {status.email}.{' '}
                {status.lastSyncedAt
                    ? `Last upload: ${new Date(
                          status.lastSyncedAt,
                      ).toLocaleString()}`
                    : 'Nothing uploaded yet'}
                {status.pending ? `. Waiting to send: ${status.pending}` : ''}
            </Text>
        )
    }

    render() {
        return (
            <>
                <SettingSection
                    title={'Sync server'}
                    description={
                        'Your own server, to sync pages, notes and spaces through. With a web app, its address is all you need to enter. Changing server signs you out.'
                    }
                    icon={'reload'}
                >
                    <Form>
                        {this.renderField(
                            'webUrl',
                            'Web app address (optional)',
                        )}
                        {this.renderField('url', 'Server address')}
                        {this.renderField('key', 'Publishable (anon) key')}
                        <div id="server-sync-save">
                            <PrimaryAction
                                type="forth"
                                size="medium"
                                label="Save server"
                                disabled={
                                    this.state.saving || this.state.loading
                                }
                                onClick={this.save}
                            />
                        </div>
                        {this.renderStatus()}
                        {this.state.status?.error && (
                            <ErrorText>{this.state.status.error}</ErrorText>
                        )}
                    </Form>
                </SettingSection>
                <AccountSwitch />
            </>
        )
    }
}

const Form = styled.div`
    display: flex;
    flex-direction: column;
    grid-gap: 10px;
    font-size: 14px;
`
const Text = styled.div`
    color: ${(props) => props.theme.colors.greyScale6};
`
const ErrorText = styled.div`
    color: ${(props) => props.theme.colors.warning};
`
const Field = styled.label`
    display: flex;
    flex-direction: column;
    grid-gap: 4px;
    color: ${(props) => props.theme.colors.white};
`
