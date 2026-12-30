import { isFromFormFieldOrMemexUI } from '../../is-form-field-or-memex-ui'

/** Long enough for a double click to become a triple click */
export const AUTO_HIGHLIGHT_DELAY_MS = 400

export interface AutoHighlighterDependencies {
    document: Document
    isEnabled(): Promise<boolean>
    hasHighlightableSelection(): boolean
    createHighlight(): Promise<void>
}

/** Highlights text as soon as it is selected with the mouse, when turned on */
export function setupAutoHighlighter(deps: AutoHighlighterDependencies) {
    let timeout: ReturnType<typeof setTimeout> | null = null
    // A click which leaves an old selection in place must not highlight it again
    let hasNewSelection = false

    const cancel = () => {
        clearTimeout(timeout)
        timeout = null
    }

    const handleMouseDown = (event: MouseEvent) => {
        hasNewSelection = false
        // The second or third click of one gesture replaces the selection
        if (event.detail > 1) {
            cancel()
        }
    }

    const handleSelectionChange = () => {
        hasNewSelection = true
    }

    const handleMouseUp = (event: MouseEvent) => {
        if (event.button !== 0 || isFromFormFieldOrMemexUI(event)) {
            return
        }
        cancel()
        timeout = setTimeout(async () => {
            if (!hasNewSelection || !deps.hasHighlightableSelection()) {
                return
            }
            hasNewSelection = false
            if (await deps.isEnabled()) {
                await deps.createHighlight()
            }
        }, AUTO_HIGHLIGHT_DELAY_MS)
    }

    // Capture phase, as pages may stop these events from bubbling
    deps.document.addEventListener('mousedown', handleMouseDown, true)
    deps.document.addEventListener('mouseup', handleMouseUp, true)
    deps.document.addEventListener('selectionchange', handleSelectionChange)

    return () => {
        cancel()
        deps.document.removeEventListener('mousedown', handleMouseDown, true)
        deps.document.removeEventListener('mouseup', handleMouseUp, true)
        deps.document.removeEventListener(
            'selectionchange',
            handleSelectionChange,
        )
    }
}
