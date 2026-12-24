import { mergeAttributes, Node } from '@tiptap/core'
import { ReactNodeViewRenderer } from '@tiptap/react'
import Component from './mediaRangeContextInsertComponent'

export default Node.create({
    name: 'mediaRangeContextInsert',

    group: 'block',

    atom: true,

    selectable: false,

    addAttributes() {
        return {
            url: {
                default: '',
            },
            from: {
                default: '',
            },
            to: {
                default: '',
            },
            class: {
                default: 'mediarange-context-insert',
            },
        }
    },

    parseHTML() {
        return [
            {
                tag: 'mediarange-context-insert',
            },
        ]
    },

    renderHTML({ HTMLAttributes }) {
        const attributes = mergeAttributes(HTMLAttributes, {
            class: 'mediarange-context-insert',
        })

        return ['mediarange-context-insert', attributes]
    },

    addNodeView() {
        return ReactNodeViewRenderer(Component)
    },
})
