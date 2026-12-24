import { TOOLTIP_CONTAINER_ID } from './constants'

export const delayed = <T extends Function>(f: T, delay: number): T => {
    let timeout = null
    const clear = () => {
        timeout && clearTimeout(timeout)
        timeout = null
    }

    const delayedFn = (...args) => {
        clear()
        timeout = setTimeout(() => {
            f(...args)
            clear()
        }, delay)
    }
    return delayedFn as any
}

export function hasUserSelectedText(getWindow: () => Window): boolean {
    const selection = getWindow().getSelection()
    if (selection.type === 'None') {
        return false
    }

    const selectedString = selection.toString().trim()
    const container = selection.getRangeAt(0).commonAncestorContainer
    const extras = isAnchorOrContentEditable(container)

    const userSelectedTextString =
        !!selection && !selection.isCollapsed && !!selectedString && !extras
    return userSelectedTextString
}

function isAnchorOrContentEditable(selected: Node): boolean {
    // Returns true if the any of the parent is an anchor element
    // or is content editable.
    let parent = selected.parentElement
    while (parent) {
        if (parent.contentEditable === 'true' || parent.nodeName === 'A') {
            return true
        }
        parent = parent.parentElement
    }
    return false
}

/**
 * Checks for certain conditions before triggering the tooltip.
 * i) Whether the selection made by the user is just text.
 * ii) Whether the selected target is not inside the tooltip itself.
 *
 * Event is undefined in the scenario of user selecting the text before the
 * page has loaded. So we don't need to check for condition ii) since the
 * tooltip wouldn't have popped up yet.
 */
export const conditionallyTriggerTooltip = delayed(
    async (
        args: {
            getWindow: () => Window
            triggerTooltip: () => void
        },
        event?: MouseEvent | TouchEvent,
    ) => {
        if (
            !hasUserSelectedText(args.getWindow) ||
            (event &&
                isTargetInsideTooltip(event, () => args.getWindow().document))
        ) {
            return
        }

        args.triggerTooltip()
    },
    10,
)

function isTargetInsideTooltip(
    event: MouseEvent | TouchEvent,
    getDocument: () => Document,
) {
    const $tooltipContainer = getDocument().getElementById(TOOLTIP_CONTAINER_ID)
    if (!$tooltipContainer) {
        // edge case, where the destroy() is called
        return true
    }
    return $tooltipContainer.contains(event.target as Node)
}
