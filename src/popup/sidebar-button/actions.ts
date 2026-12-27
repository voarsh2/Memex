import { createAction } from 'redux-act'

import { getSidebarState, setSidebarState } from '../../sidebar-overlay/utils'
import {
    remoteFunction,
    runInTabViaBg,
    runInBackground,
} from 'src/util/webextensionRPC'
import type { InPageUIInterface } from 'src/in-page-ui/background/types'
import { Thunk } from '../types'
import * as selectors from './selectors'
import * as popup from '../selectors'
import { InPageUIContentScriptRemoteInterface } from 'src/in-page-ui/content_script/types'

export const setSidebarFlag = createAction<boolean>('tooltip/setSidebarFlag')

export const init: () => Thunk = () => async (dispatch) => {
    const sidebar = await getSidebarState()
    dispatch(setSidebarFlag(sidebar))
}

export const toggleSidebarFlag: () => Thunk = () => async (
    dispatch,
    getState,
) => {
    const state = getState()
    const wasEnabled = selectors.isSidebarEnabled(state)

    await setSidebarState(!wasEnabled)
    dispatch(setSidebarFlag(!wasEnabled))

    const isLoggable = popup.isLoggable(state)
    if (!isLoggable) {
        return
    }

    const tabId = popup.tabId(state)
    const ribbon = runInTabViaBg<InPageUIContentScriptRemoteInterface>(tabId)

    if (wasEnabled) {
        await ribbon.removeRibbon()
    } else {
        await ribbon.insertRibbon()
    }
}

export const openSideBar: () => Thunk = () => async (dispatch, getState) => {
    const state = getState()
    const isLoggable = popup.isLoggable(state)
    if (!isLoggable) {
        return
    }

    // The background waits for the page's content script, if need be
    await runInBackground<InPageUIInterface<'caller'>>().showSidebar()
}
