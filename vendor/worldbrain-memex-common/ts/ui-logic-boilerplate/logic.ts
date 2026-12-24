import {
    PromptTemplatesEvent,
    PromptTemplatesDependencies,
    PromptTemplatesState,
} from './types'
import { UIEventHandler, UILogic } from 'ui-logic-core/ts'

type EventHandler<EventName extends keyof PromptTemplatesEvent> =
    UIEventHandler<PromptTemplatesState, PromptTemplatesEvent, EventName>

export default class PromptTemplatesLogic extends UILogic<
    PromptTemplatesState,
    PromptTemplatesEvent
> {
    constructor(private dependencies: PromptTemplatesDependencies) {
        super()
    }

    init: EventHandler<'init'> = async () => {
        this.getInitialState()
    }

    getInitialState(): PromptTemplatesState {
        return null
    }

    saveNewTemplate: EventHandler<'saveNewTemplate'> = async ({ event }) => {
        return null
    }
}
