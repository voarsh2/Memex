import type { UndoHistoryEntry } from '@worldbrain/memex-common/ts/in-page-ui/highlighting/types'
import { isFromFormFieldOrMemexUI } from './is-form-field-or-memex-ui'

export interface UndoHighlightDependencies {
    document: Document
    /** Highlights made since the page loaded, newest first, by local ID */
    getHistory(): UndoHistoryEntry[]
    setHistory(history: UndoHistoryEntry[]): void
    getPageUrl(): string
    deleteAnnotation(localId: string): Promise<void>
}

/** Ctrl/Cmd+Z on the page takes back the last highlight made on it */
export function setupUndoHighlight(deps: UndoHighlightDependencies) {
    deps.document.addEventListener('keydown', async (event) => {
        // The page may use the key for an undo of its own
        if (
            event.defaultPrevented ||
            event.key !== 'z' ||
            !(event.metaKey || event.ctrlKey) ||
            isFromFormFieldOrMemexUI(event)
        ) {
            return
        }
        const [last, ...rest] = deps.getHistory()
        if (!last) {
            return
        }
        // The history is of one page: it is of no use on another
        if (last.url !== deps.getPageUrl()) {
            deps.setHistory([])
            return
        }
        deps.setHistory(rest)
        await deps.deleteAnnotation(last.id as string)
    })
}
