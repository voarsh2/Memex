import {
    ImagePreviewModalEvent,
    ImagePreviewModalDependencies,
    ImagePreviewModalState,
} from './types'
import { UIEventHandler, UILogic } from 'ui-logic-core/ts'

type EventHandler<EventName extends keyof ImagePreviewModalEvent> =
    UIEventHandler<ImagePreviewModalState, ImagePreviewModalEvent, EventName>

export default class PromptTemplatesLogic extends UILogic<
    ImagePreviewModalState,
    ImagePreviewModalEvent
> {
    constructor(private dependencies: ImagePreviewModalDependencies) {
        super()
    }

    init: EventHandler<'init'> = async () => {
        this.getInitialState()
    }

    getInitialState(): ImagePreviewModalState {
        return null
    }

    saveNewTemplate: EventHandler<'saveNewTemplate'> = async ({ event }) => {
        return null
    }
}
