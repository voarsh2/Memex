import { mergeAttributes, Node } from '@tiptap/core'
import { ReactNodeViewRenderer } from '@tiptap/react'
import Component from './selectedTextContextComponent'

export default Node.create({
    name: 'selectedTextContextInsert',
    group: 'block',
    content: 'inline*',

    addAttributes() {
        return {
            class: {
                default: 'selectedText-context-insert',
            },
        }
    },

    parseHTML() {
        return [
            {
                tag: 'div.selectedText-context-insert',
            },
        ]
    },

    renderHTML({ HTMLAttributes }) {
        const attributes = mergeAttributes(HTMLAttributes, {
            class: 'selectedText-context-insert',
        })

        return ['div', attributes, 0]
    },

    addNodeView() {
        return ReactNodeViewRenderer(Component)
    },
})
