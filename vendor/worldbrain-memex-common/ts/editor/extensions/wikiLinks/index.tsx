import { Node, mergeAttributes } from '@tiptap/core'
import { Plugin, TextSelection } from '@tiptap/pm/state'

declare module '@tiptap/core' {
    interface Commands<ReturnType> {
        wikiLinks: {
            /**
             * Insert a custom clickable node.
             */
            insertWikiLinkNode: (options: {
                id: string
                content: string
                delimiter: string
            }) => ReturnType
        }
    }
}

export interface WikiLinkOptions {
    HTMLAttributes: Record<string, any>
}

export const WikiLinks = Node.create<WikiLinkOptions>({
    name: 'wikiLinks',

    group: 'inline',

    inline: true,
    content: 'inline*',

    selectable: false,

    addAttributes() {
        return {
            class: {
                default: null,
            },
        }
    },

    parseHTML() {
        return [
            {
                tag: 'span.memex-wikilink',
                getAttrs: (domNode) => {
                    const element = domNode as HTMLElement
                    return {
                        id: element.getAttribute('id'),
                        class: element.getAttribute('class'),
                        content: element.getAttribute('content'), // Ensure this attribute is extracted
                    }
                },
            },
            {
                tag: 'span.memex-wikilink-delimiter',
                getAttrs: (domNode) => {
                    const element = domNode as HTMLElement
                    return {
                        id: element.getAttribute('id'),
                        class: element.getAttribute('class'),
                        content: element.getAttribute('content'), // Ensure this attribute is extracted
                    }
                },
            },
        ]
    },
    renderHTML({ HTMLAttributes }) {
        return ['span', mergeAttributes(HTMLAttributes), 0]
    },

    addCommands() {
        return {
            insertWikiLinkNode: (options) => ({ tr, state, commands }) => {
                const { id, content, delimiter } = options
                const { selection } = state
                const { from, to } = selection
                let startPos = from - 2 // Adjust for the opening '[['
                let endPos = to + 2
                startPos = Math.max(startPos, 0)
                endPos = Math.min(endPos, tr.doc.content.size)
                if (delimiter === 'wikilink') {
                    commands.deleteRange({ from: startPos + 1, to: endPos })
                    commands.insertContent({
                        type: this.name,
                        attrs: {
                            class: 'memex-wikilink-delimiter',
                        },
                        content: [
                            {
                                type: 'text',
                                text: '[[',
                            },
                        ],
                    })
                    commands.insertContent({
                        type: this.name,
                        attrs: { class: 'memex-wikilink' },
                        content: [
                            {
                                type: 'text',
                                text: content,
                            },
                        ],
                    })
                    commands.insertContent({
                        type: this.name,
                        attrs: {
                            class: 'memex-wikilink-delimiter',
                        },
                        content: [
                            {
                                type: 'text',
                                text: ']]',
                            },
                        ],
                    })
                }
                if (delimiter === 'hashtag') {
                    commands.deleteRange({ from: startPos + 2, to: endPos })
                    commands.insertContent({
                        type: this.name,
                        attrs: {
                            class: 'memex-wikilink-delimiter',
                        },
                        content: [
                            {
                                type: 'text',
                                text: '#',
                            },
                        ],
                    })
                    commands.insertContent({
                        type: this.name,
                        attrs: { class: 'memex-wikilink' },
                        content: [
                            {
                                type: 'text',
                                text: content,
                            },
                        ],
                    })
                }

                return true
            },
        }
    },
})
