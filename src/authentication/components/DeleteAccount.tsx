import * as React from 'react'
import styled from 'styled-components'
import { PrimaryAction } from '@worldbrain/memex-common/ts/common-ui/components/PrimaryAction'
import TextField from '@worldbrain/memex-common/ts/common-ui/components/text-field'
import { serverSync } from 'src/util/remote-functions-background'

interface State {
    stage: 'closed' | 'confirming' | 'deleting' | 'deleted'
    typed: string
    error?: string
}

export default class DeleteAccount extends React.Component<
    { email: string },
    State
> {
    state: State = { stage: 'closed', typed: '' }

    private get confirmed() {
        return (
            this.state.typed.trim().toLowerCase() ===
            this.props.email.toLowerCase()
        )
    }

    private remove = async () => {
        if (!this.confirmed || this.state.stage !== 'confirming') {
            return
        }
        this.setState({ stage: 'deleting', error: undefined })
        try {
            const { error } = await serverSync.deleteAccount()
            this.setState(
                error ? { stage: 'confirming', error } : { stage: 'deleted' },
            )
        } catch (error) {
            this.setState({
                stage: 'confirming',
                error: error instanceof Error ? error.message : String(error),
            })
        }
    }

    render() {
        const { stage, typed, error } = this.state
        if (stage === 'closed') {
            return (
                <PrimaryAction
                    label="Delete Account"
                    onClick={() => this.setState({ stage: 'confirming' })}
                    size="medium"
                    type="tertiary"
                />
            )
        }
        if (stage === 'deleted') {
            return (
                <Text id="account-deleted">
                    Your account has been deleted and you are signed out.
                    Everything saved on this device is still here.
                </Text>
            )
        }
        return (
            <Box>
                <Text>
                    This deletes your account and everything it has on the
                    server, including shared spaces and the links to them. It
                    cannot be undone.
                </Text>
                <Text>
                    What is on this device stays. Saved page copies which only
                    the server has are downloaded here first, which can take a
                    while.
                </Text>
                <Label>
                    Type {this.props.email} to confirm
                    <TextField
                        id="delete-account-email"
                        value={typed}
                        disabled={stage === 'deleting'}
                        onChange={(e) =>
                            this.setState({
                                typed: (e.target as HTMLInputElement).value,
                            })
                        }
                    />
                </Label>
                {error && <ErrorText>{error}</ErrorText>}
                <Actions>
                    <div id="delete-account-confirm">
                        <PrimaryAction
                            label={
                                stage === 'deleting'
                                    ? 'Deleting...'
                                    : 'Delete my account'
                            }
                            onClick={this.remove}
                            disabled={!this.confirmed || stage === 'deleting'}
                            size="medium"
                            type="secondary"
                        />
                    </div>
                    <PrimaryAction
                        label="Cancel"
                        onClick={() =>
                            this.setState({
                                stage: 'closed',
                                typed: '',
                                error: undefined,
                            })
                        }
                        disabled={stage === 'deleting'}
                        size="medium"
                        type="tertiary"
                    />
                </Actions>
            </Box>
        )
    }
}

const Box = styled.div`
    display: flex;
    flex-direction: column;
    grid-gap: 10px;
    width: 100%;
`
const Actions = styled.div`
    display: flex;
    grid-gap: 10px;
`
const Text = styled.div`
    color: ${(props) => props.theme.colors.greyScale6};
    font-size: 14px;
`
const Label = styled.label`
    display: flex;
    flex-direction: column;
    grid-gap: 4px;
    color: ${(props) => props.theme.colors.white};
    font-size: 14px;
`
const ErrorText = styled.div`
    color: ${(props) => props.theme.colors.warning};
    font-size: 14px;
`
