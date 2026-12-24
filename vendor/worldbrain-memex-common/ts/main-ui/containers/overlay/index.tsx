import React from 'react'
import { UIElement } from '../../classes'
import { UIElementServices } from '../../../services/types'
import Logic from './logic'

export { OverlayContainer } from './container'

const defaultIdGenerator = (() => {
    let counter = 0
    return () => ++counter
})()

export interface OverlayProps {
    idGenerator?: () => number
    onCloseRequested?: () => void
    services: UIElementServices<'overlay'>
    children: React.ReactNode
    transparent?: boolean
}

export default class Overlay extends UIElement<OverlayProps> {
    private closeHandler: () => void
    private id: number

    constructor(props: OverlayProps) {
        super(props, { logic: new Logic() })

        this.id = (props.idGenerator || defaultIdGenerator)()

        this.closeHandler = () => {
            this.props.onCloseRequested?.()
        }

        this.props.services.overlay.events.emit('contentUpdated', {
            id: this.id,
            content: props.children,
            transparent: props.transparent,
        })
    }

    componentWillReceiveProps(props: OverlayProps) {
        this.props.services.overlay.events.emit('contentUpdated', {
            id: this.id,
            content: props.children,
            transparent: props.transparent,
        })
    }

    async componentDidMount() {
        this.props.services.overlay.events.on('closeRequest', ({ id }) => {
            if (id === this.id) {
                this.closeHandler()
            }
        })
        await super.componentDidMount()
    }

    async componentWillUnmount() {
        this.props.services.overlay.events.off(
            'closeRequest',
            this.closeHandler,
        )
        this.props.services.overlay.events.emit('contentUpdated', {
            id: this.id,
            content: null,
        })
        await super.componentWillUnmount()
    }

    render() {
        return <div></div>
    }
}
