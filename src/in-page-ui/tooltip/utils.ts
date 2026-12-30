import { getLocalStorage, setLocalStorage } from 'src/util/storage'
import * as constants from './constants'

export const getTooltipState: () => Promise<boolean> = async () =>
    await getLocalStorage(
        constants.TOOLTIP_STORAGE_NAME,
        constants.TOOLTIP_DEFAULT_OPTION,
    )

export const getHighlightsState: () => Promise<boolean> = async () =>
    await getLocalStorage(
        constants.HIGHLIGHTS_STORAGE_NAME,
        constants.HIGHLIGHTS_DEFAULT_OPTION,
    )

export const setHighlightsState = async (
    highlightsValue: boolean,
): Promise<void> =>
    setLocalStorage(constants.HIGHLIGHTS_STORAGE_NAME, highlightsValue)

export const setTooltipState = async (tooltipValue: boolean): Promise<void> =>
    setLocalStorage(constants.TOOLTIP_STORAGE_NAME, tooltipValue)

export const getAutoHighlightState = async (): Promise<boolean> =>
    getLocalStorage(
        constants.AUTO_HIGHLIGHT_STORAGE_NAME,
        constants.AUTO_HIGHLIGHT_DEFAULT_OPTION,
    )

export const setAutoHighlightState = async (value: boolean): Promise<void> =>
    setLocalStorage(constants.AUTO_HIGHLIGHT_STORAGE_NAME, value)

/**
 * Sets up a callback to run on content script shutdown (when a new script starts up).
 * More info: https://stackoverflow.com/questions/25840674/chrome-runtime-sendmessage-throws-exception-from-content-script-after-reloading/25844023#25844023
 */
export function runOnScriptShutdown(callback) {
    const destroyEvent = `destroy-${chrome.runtime.id}`
    document.dispatchEvent(new CustomEvent(destroyEvent))

    document.addEventListener(destroyEvent, function () {
        document.removeEventListener(destroyEvent, this)
        callback()
    })
}
