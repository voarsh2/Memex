import {
    clearEditorContent,
    replaceEditorContent,
} from '@worldbrain/memex-common/ts/editor/content'

describe('editor controlled-content commands', () => {
    it('suppresses update events when replacing content from outside the editor', () => {
        const setContent = jest.fn()
        const editor = {
            commands: {
                setContent,
                clearContent: jest.fn(),
            },
        }

        replaceEditorContent(editor, '<p>loaded note</p>')

        expect(setContent).toHaveBeenCalledWith('<p>loaded note</p>', {
            emitUpdate: false,
        })
    })

    it('suppresses update events when resetting the editor', () => {
        const clearContent = jest.fn()
        const editor = {
            commands: {
                setContent: jest.fn(),
                clearContent,
            },
        }

        clearEditorContent(editor)

        expect(clearContent).toHaveBeenCalledWith(false)
    })
})
