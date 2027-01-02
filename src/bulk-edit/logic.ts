import type { JSX } from 'react'
import { UILogic, UIEvent, UIEventHandler } from 'ui-logic-core/ts'
import type { TaskState } from 'ui-logic-core/ts/types'
import { getBulkEditItems } from './utils'

import { BULK_SELECT_STORAGE_KEY } from './constants'
import type { BulkEditCollection } from './types'

export interface Dependencies {
    // contentSharingBG: ContentSharingInterface
    // spacesBG: RemoteCollectionsInterface
    // searchBG: SearchInterface
    deleteBulkSelection: () => Promise<void>
    selectAllPages: () => Promise<void>
    clearBulkSelection: () => Promise<void>
    bulkDeleteLoadingState: TaskState
    bulkEditSpacesLoadingState: TaskState
    spacePicker: () => JSX.Element
    citeMenu: () => JSX.Element
}

export type Event = UIEvent<{
    promptConfirmDeleteBulkSelection: { isShown: boolean }
    showCiteMenu: { isShown: boolean }
    showSpacePicker: { isShown: boolean }
    deleteBulkSelection: { pageId: boolean }
    selectAllPages: null
}>

export interface State {
    loadState: TaskState
    itemCounter: number
    showConfirmBulkDeletion: boolean
    showSpacePicker: boolean
    showCiteMenu: boolean
    selectAllLoadingState: TaskState
}

type EventHandler<EventName extends keyof Event> = UIEventHandler<
    State,
    Event,
    EventName
>

export default class BulkEditLogic extends UILogic<State, Event> {
    static MSG_TIMEOUT = 2000

    constructor(protected dependencies: Dependencies) {
        super()
        this.listenToNewBulkItems = this.listenToNewBulkItems.bind(this)
    }

    getInitialState = (): State => ({
        loadState: 'pristine',
        itemCounter: null,
        showConfirmBulkDeletion: false,
        showSpacePicker: false,
        selectAllLoadingState: 'pristine',
        showCiteMenu: false,
    })

    init: EventHandler<'init'> = async () => {
        this.countItems(await getBulkEditItems())
        chrome.storage.onChanged.addListener(this.listenToNewBulkItems)
    }

    listenToNewBulkItems(changes) {
        const change = changes[BULK_SELECT_STORAGE_KEY]
        if (change) {
            this.countItems(change.newValue)
        }
    }

    private countItems(items: BulkEditCollection | undefined) {
        this.emitMutation({
            itemCounter: { $set: items ? Object.keys(items).length : null },
        })
    }

    showSpacePicker: EventHandler<'showSpacePicker'> = async ({
        previousState,
        event,
    }) => {
        this.emitMutation({
            showSpacePicker: { $set: event.isShown },
        })
    }

    promptConfirmDeleteBulkSelection: EventHandler<'promptConfirmDeleteBulkSelection'> =
        async ({ previousState, event }) => {
            this.emitMutation({
                showConfirmBulkDeletion: { $set: event.isShown },
            })
        }
    showCiteMenu: EventHandler<'showCiteMenu'> = async ({
        previousState,
        event,
    }) => {
        this.emitMutation({
            showCiteMenu: { $set: event.isShown },
        })
    }

    deleteBulkSelection: EventHandler<'deleteBulkSelection'> = async ({
        previousState,
        event,
    }) => {
        this.dependencies.deleteBulkSelection()
        this.emitMutation({
            showConfirmBulkDeletion: { $set: false },
        })
    }
    selectAllPages: EventHandler<'selectAllPages'> = async ({
        previousState,
        event,
    }) => {
        this.emitMutation({
            selectAllLoadingState: { $set: 'running' },
        })

        await this.dependencies.selectAllPages()
        this.emitMutation({
            selectAllLoadingState: { $set: 'pristine' },
        })
    }
}
