/*
DOM manipulation helper functions
*/
import React from 'react'
import { createRoot, Root as ReactRoot } from 'react-dom/client'
import { StyleSheetManager, ThemeProvider } from 'styled-components'

import {
    loadThemeVariant,
    theme,
} from 'src/common-ui/components/design-library/theme'
import type { SyncSettingsStoreInterface } from 'src/sync-settings/types'
import type { MemexThemeVariant } from '@worldbrain/memex-common/ts/common-ui/styles/types'
import { getHTML5VideoTimestamp } from '@worldbrain/memex-common/ts/editor/utils'
import YoutubeButtonMenu, { timestampLink } from './components/youtubeActionBar'
import { RemoteSyncSettingsInterface } from 'src/sync-settings/background/types'
import { SyncSettingsStore } from 'src/sync-settings/util'
import * as constants from './constants'

interface RootProps {
    rootEl: HTMLElement
    syncSettingsBG: RemoteSyncSettingsInterface
    syncSettings: SyncSettingsStore<'openAI'>
    annotationsFunctions: any
    transcriptFunctions: any
    browserAPIs: typeof chrome
    removeYoutubeBar: () => void
}

interface RootState {
    themeVariant?: MemexThemeVariant
}

class Root extends React.Component<RootProps, RootState> {
    state: RootState = {}

    async componentDidMount() {
        this.setState({
            themeVariant: await loadThemeVariant(),
        })
    }

    render() {
        const { themeVariant } = this.state
        if (!themeVariant) {
            return null
        }
        const { props } = this

        return (
            // Rules written as text stay with the bar when it is taken out of the
            // page and put back: ones added to the stylesheet itself are lost
            <StyleSheetManager
                enableVendorPrefixes
                disableCSSOMInjection
                target={props.rootEl}
            >
                <ThemeProvider theme={theme({ variant: themeVariant })}>
                    <YoutubeButtonMenu
                        annotationsFunctions={props.annotationsFunctions}
                        transcriptFunctions={props.transcriptFunctions}
                        syncSettingsBG={props.syncSettingsBG}
                        syncSettings={props.syncSettings}
                        getRootElement={() => props.rootEl}
                        browserAPIs={props.browserAPIs}
                        removeYoutubeBar={() => props.removeYoutubeBar()}
                    />
                </ThemeProvider>
            </StyleSheetManager>
        )
    }
}

let removeInterface: (() => void) | undefined

/**
 * Adds Memex's parts to a watch page, and again whenever YouTube draws over
 * them: it builds the page as it goes and reuses it for the next video
 */
export const handleRenderYoutubeInterface = async (
    syncSettings: SyncSettingsStore<'openAI'>,
    syncSettingsBG: RemoteSyncSettingsInterface,
    annotationsFunctions: any,
    transcriptFunctions: any,
    browserAPIs: typeof chrome,
) => {
    removeInterface?.()
    const target = document.createElement('div')
    target.setAttribute('id', constants.REACT_ROOTS.youtubeInterface)
    let root: ReactRoot | undefined

    const inject = () => {
        const below = document.querySelector('#below')
        // Only once it is in the page: a detached element can't be given styles
        if (below && !target.isConnected) {
            below.insertAdjacentElement('afterbegin', target)
        }
        if (target.isConnected && !root) {
            root = createRoot(target)
            root.render(
                <Root
                    rootEl={target}
                    syncSettings={syncSettings}
                    annotationsFunctions={annotationsFunctions}
                    transcriptFunctions={transcriptFunctions}
                    browserAPIs={browserAPIs}
                    syncSettingsBG={syncSettingsBG}
                    removeYoutubeBar={() => removeInterface()}
                />,
            )
        }
        addContextMenuEntry(annotationsFunctions)
        addChapterSummaryButton(annotationsFunctions)
    }
    const observer = new MutationObserver(inject)
    removeInterface = () => {
        observer.disconnect()
        root?.unmount()
        target.remove()
    }
    observer.observe(document.body, { childList: true, subtree: true })
    inject()
}

const memexIcon = () =>
    `<img src="${chrome.runtime.getURL(
        '/img/memex-icon.svg',
    )}" style="height: 23px; padding-left: 2px; display: flex; width: auto"/>`

/** An entry in the menu shown by right-clicking the video */
function addContextMenuEntry(annotationsFunctions: any) {
    const panel = document.querySelector('.ytp-contextmenu .ytp-panel-menu')
    const id = 'memex-youtube-menu-button'
    if (!panel || document.getElementById(id)) {
        return
    }
    const entry = document.createElement('div')
    entry.id = id
    entry.className = 'ytp-menuitem'
    entry.onclick = () => {
        const [url, time] = getHTML5VideoTimestamp()
        annotationsFunctions.createYoutubeTimestamp(timestampLink(url, time))
    }
    entry.innerHTML = `<div class="ytp-menuitem-icon">${memexIcon()}</div><div class="ytp-menuitem-label" style="white-space: nowrap">Add Note to current time</div><div class="ytp-menuitem-content"></div>`
    panel.prepend(entry)
}

/** Above the chapters in a description which has them */
function addChapterSummaryButton(annotationsFunctions: any) {
    const id = 'memex-chapter-summary-button'
    if (document.getElementById(id)) {
        return
    }
    const videoId = new URL(window.location.href).searchParams.get('v')
    const chapters = document
        .querySelector(
            `#description-inline-expander ytd-macro-markers-list-item-renderer a[href^="/watch?v=${videoId}&"]`,
        )
        ?.closest('ytd-horizontal-card-list-renderer')
    if (!chapters) {
        return
    }
    const button = document.createElement('div')
    button.id = id
    button.style.cssText =
        'display: flex; align-items: center; flex-wrap: wrap; gap: 15px; width: fit-content; margin: 10px 0; padding: 10px 16px; border-radius: 5px; background-color: #12131b; color: #c6f0d4; font: 14px Arial; cursor: pointer'
    button.onclick = () => annotationsFunctions.openChapterSummary()
    button.innerHTML = `${memexIcon()}<div style="white-space: nowrap">Summarize Chapters</div>`
    chapters.insertAdjacentElement('beforebegin', button)
}
