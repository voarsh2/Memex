import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from 'prosemirror-state'

export const NoNewLine = Extension.create({
    name: 'no_new_line',

    addProseMirrorPlugins() {
        return [
            new Plugin({
                key: new PluginKey('eventHandler'),
                props: {
                    handleKeyDown: (view, event) => {
                        const metaKeyPressed =
                            navigator.platform === 'MacIntel'
                                ? event.metaKey
                                : event.ctrlKey

                        if (event.key === 'Enter' && metaKeyPressed) {
                            return true
                        }
                    },
                    // … and many, many more.
                    // Here is the full list: https://prosemirror.net/docs/ref/#view.EditorProps
                },
            }),
        ]
    },
})
