import type { UILogic } from 'ui-logic-core'
import update from 'immutability-helper'

/** Drives a UILogic instance in tests, tracking the state it produces. */
export class TestLogicContainer<State, Event> {
    state: State

    constructor(public logic: UILogic<State, Event>) {
        this.state = logic.getInitialState()
        logic.events.on('mutation', (mutation) => {
            this.state = update(this.state, mutation as any)
        })
    }

    async init() {
        await this.processEvent('init' as keyof Event, undefined)
    }

    async cleanup() {
        await this.processEvent('cleanup' as keyof Event, undefined)
    }

    async processEvent<EventName extends keyof Event>(
        eventName: EventName,
        event: Event[EventName],
        options?: { skipSideEffects?: boolean },
    ) {
        await this.logic.processUIEvent(eventName, {
            previousState: this.state,
            event: event as any,
            optional: eventName === 'init' || eventName === 'cleanup',
        })
    }

    processMutation(mutation) {
        this.state = update(this.state, mutation)
    }
}
