import { mergeAttributes, Node } from '@tiptap/core'
import { ReactNodeViewRenderer } from '@tiptap/react'
import Component from './pageContextInsertComponent'

declare module '@tiptap/core' {
    interface Commands<ReturnType> {
        pageContextInsert: {
            /**
             * Insert a custom clickable node.
             */
            updatePageContextAttributes: (
                isLocalFetchEnabled: boolean,
            ) => ReturnType
        }
    }
}

export const PageContextInsertExtension = (
    setLocalFetchSetting,
    isLocalFetchEnabled,
    getRootElement,
    readOnly,
    params?: {
        omitLocalFetch?: boolean
    },
) => {
    return Node.create({
        name: 'pageContextInsert',

        group: 'block',

        atom: true,

        selectable: false,

        addAttributes() {
            return {
                pageurl: {
                    default: '',
                },
                displayRemoveButton: {
                    default: true,
                },
                class: {
                    default: 'page-context-insert',
                },
                setLocalFetchSetting: {
                    default: setLocalFetchSetting,
                },
                omitLocalFetch: {
                    default: params?.omitLocalFetch ?? false,
                },
                isLocalFetchEnabled: {
                    default: isLocalFetchEnabled,
                },
                getRootElement: {
                    default: getRootElement,
                },
                readOnly: {
                    default: readOnly,
                },
            }
        },

        parseHTML() {
            return [
                {
                    tag: 'page-context-insert',
                },
            ]
        },

        renderHTML({ HTMLAttributes }) {
            const attributes = mergeAttributes(HTMLAttributes, {
                class: 'page-context-insert',
            })

            return ['page-context-insert', attributes]
        },

        addCommands() {
            return {
                updatePageContextAttributes: (options) => ({
                    tr,
                    state,
                    commands,
                }) => {
                    return true
                },
            }
        },

        addNodeView() {
            return ReactNodeViewRenderer(Component)
        },
    })
}
