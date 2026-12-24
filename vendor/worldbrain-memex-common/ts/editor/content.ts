import type { Content } from '@tiptap/core'

interface EditorContentCommands {
    setContent: (
        content: Content,
        options?: { emitUpdate?: boolean },
    ) => unknown
    clearContent: (emitUpdate?: boolean) => unknown
}

interface EditorContentTarget {
    commands: EditorContentCommands
}

/**
 * Replace editor content as a controlled/external update.
 *
 * Tiptap 3 emits an `update` event from `setContent()` by default. Content
 * loaded during editor creation or supplied by a parent must not be treated as
 * user input, otherwise the editor's save callback can persist the same value
 * again while it is still being initialised.
 */
export function replaceEditorContent(
    editor: EditorContentTarget,
    content: Content,
): void {
    editor.commands.setContent(content, { emitUpdate: false })
}

/**
 * Clear editor content without presenting the reset as user input.
 */
export function clearEditorContent(
    editor: EditorContentTarget,
): void {
    editor.commands.clearContent(false)
}
