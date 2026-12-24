import { mergeAttributes, Node } from '@tiptap/core'
import { ReactNodeViewRenderer } from '@tiptap/react'
import Component from './youtubeTimestampComponent'
import { YoutubePlayer } from '../../../../services/youtube/types'

export const youtubeTimestamp = (getYoutubePlayer: () => YoutubePlayer) => {
    return Node.create({
        name: 'youtubeTimestamp',

        group: 'block',

        atom: true,

        addAttributes() {
            return {
                url: {
                    default: '',
                },
                timestamp: {
                    default: '',
                },
                class: {
                    default: 'youtube-timestamp',
                },
            }
        },

        parseHTML() {
            return [
                {
                    tag: 'youtube-timestamp',
                },
            ]
        },

        renderHTML({ HTMLAttributes }) {
            const attributes = mergeAttributes(HTMLAttributes, {
                class: 'youtube-timestamp',
            })

            return ['youtube-timestamp', attributes]
        },

        addNodeView() {
            return ReactNodeViewRenderer(Component)
        },
    })
}
