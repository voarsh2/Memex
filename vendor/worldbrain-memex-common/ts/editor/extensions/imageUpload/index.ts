import { Node, nodeInputRule } from '@tiptap/core'

import { uploadImagePlugin, UploadFn, getRemoteIdFn } from './upload_image'
import {
    UploadImageParams,
    UploadImageResult,
} from '../../../image-support/types'

/**
 * Tiptap Extension to upload images
 * @see  https://gist.github.com/slava-vishnyakov/16076dff1a77ddaca93c4bccd4ec4521#gistcomment-3744392
 * @since 7th July 2021
 *
 * Matches following attributes in Markdown-typed image: [, alt, src, title]
 *
 * Example:
 * ![Lorem](image.jpg) -> [, "Lorem", "image.jpg"]
 * ![](image.jpg "Ipsum") -> [, "", "image.jpg", "Ipsum"]
 * ![Lorem](image.jpg "Ipsum") -> [, "Lorem", "image.jpg", "Ipsum"]
 */

interface ImageOptions {
    inline: boolean
    HTMLAttributes: Record<string, any>
}

const IMAGE_INPUT_REGEX = /!\[(.+|:?)\]\((\S+)(?:(?:\s+)["'](\S+)["'])?\)/

declare module '@tiptap/core' {
    interface Commands<ReturnType>
        extends Partial<
            Record<
                'image',
                {
                    setImage: (options: {
                        src: string
                        alt?: string
                        title?: string
                        remoteid: string // Ensure this is recognized as part of the options
                    }) => ReturnType
                }
            >
        > {}
}

export const TipTapCustomImage = (
    getRemoteIdFn: getRemoteIdFn,
    uploadFn: (params: UploadImageParams) => Promise<UploadImageResult>,
    uploadImage: boolean,
    openImageInPreview: (imageSource: string) => Promise<void>,
) => {
    return Node.create<ImageOptions>({
        name: 'image',

        inline() {
            return this.options.inline
        },

        group() {
            return this.options.inline ? 'inline' : 'block'
        },

        draggable: true,

        addAttributes() {
            return {
                src: {
                    default: null,
                },
                alt: {
                    default: null,
                },
                title: {
                    default: null,
                },
                remoteid: {
                    default: null,
                },
            }
        },
        parseHTML: () => [
            {
                tag: 'img[src]',
                getAttrs: (dom) => {
                    if (typeof dom === 'string') return {}
                    const element = dom as HTMLImageElement

                    const obj = {
                        src: element.getAttribute('src'),
                        title: element.getAttribute('title'),
                        alt: element.getAttribute('alt'),
                        remoteid: element.getAttribute('remoteid'),
                    }
                    return obj
                },
            },
        ],
        renderHTML: ({ node, HTMLAttributes }) => {
            return [
                'img',
                {
                    ...HTMLAttributes, // Spread existing attributes
                    remoteid: node.attrs.remoteid, // Add the remoteid attribute
                },
            ]
        },

        addCommands() {
            return {
                setImage: (attrs: {
                    src: string
                    alt?: string
                    title?: string
                    remoteid?: string
                }) => ({ state, dispatch, editor }) => {
                    const { selection, doc } = state
                    let position = selection.$head
                        ? selection.$head.pos
                        : selection.$to.pos

                    // Check if the editor's innerText is empty
                    if (editor.getCharacterCount() === 0) {
                        editor.commands.clearNodes()
                        position = 0 // Set position to the very first if editor is empty
                    } else if (position > 1) {
                        // Adjust position if not at the start of the document and not empty
                        position -= 1
                    }

                    const node = this.type.create(attrs)
                    const transaction = state.tr.insert(position, node)

                    uploadFn({
                        id: attrs.remoteid,
                        image: attrs.src,
                    })
                    return dispatch?.(transaction)
                },
            }
        },
        addInputRules() {
            return [
                nodeInputRule({
                    find: IMAGE_INPUT_REGEX,
                    type: this.type,
                    getAttributes: (match) => {
                        const [, alt, src, title, remoteid] = match
                        return {
                            src,
                            alt,
                            title,
                            remoteid,
                        }
                    },
                }),
            ]
        },
        addProseMirrorPlugins() {
            return [uploadImagePlugin(getRemoteIdFn, uploadFn, uploadImage)]
        },
        addNodeView() {
            return ({ node, getPos, editor }) => {
                const dom = document.createElement('img')
                dom.setAttribute('src', node.attrs.src)
                dom.setAttribute('alt', node.attrs.alt)
                dom.setAttribute('title', node.attrs.title)
                dom.setAttribute('remoteid', node.attrs.remoteid)

                dom.addEventListener('click', () => {
                    openImageInPreview(node.attrs.src)
                })

                return {
                    dom,
                }
            }
        },
    })
}
