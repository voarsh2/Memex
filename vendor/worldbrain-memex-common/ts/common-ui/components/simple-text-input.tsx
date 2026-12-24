import React from 'react'

interface State {
    value?: string
    prevValue?: string
}

type InputProps = React.DetailedHTMLProps<
    React.InputHTMLAttributes<HTMLInputElement>,
    HTMLInputElement
>

interface Props extends InputProps {
    onConfirm?: () => void
    value?: string
    label?: string
    error?: boolean
    errorMessage?: string
}

export default class SimpleTextInput extends React.Component<Props, State> {
    state: State = {}

    constructor(props: Props) {
        super(props)
        this.state.value = props?.value ?? ''
        this.state.prevValue = props?.value ?? ''
    }

    componentWillReceiveProps(props: Props) {
        const { state } = this
        if (props.value !== state.value) {
            this.setState({ value: props.value })
        }
    }

    handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        this.setState({ prevValue: this.state.value, value: e.target.value })
        this.props?.onChange?.(e)
    }

    renderElement() {
        const { onConfirm } = this.props
        return (
            <input
                {...(this.props as any)}
                onChange={this.handleChange}
                value={this.state.value}
                onKeyDown={(event) => {
                    if (onConfirm && event.keyCode === 13) {
                        return onConfirm()
                    }
                    this.props.onKeyDown?.(event as any)
                }}
            />
        )
    }

    render() {
        return this.renderElement()
    }
}
