/**
 * function for image drag n drop(for tiptap)
 * @see https://gist.github.com/slava-vishnyakov/16076dff1a77ddaca93c4bccd4ec4521#gistcomment-3744392
 */
export type UploadFn = (params: UploadImageParams) => Promise<UploadImageResult>
export type getRemoteIdFn = () => Promise<string>
import { TextSelection } from 'prosemirror-state'
import { Plugin, NodeSelection } from 'prosemirror-state'
import {
    UploadImageParams,
    UploadImageResult,
} from '../../../image-support/types'

export const uploadImagePlugin = (
    getRemoteStorageURL: getRemoteIdFn,
    uploadImageFunction: UploadFn,
    uploadImage: boolean,
) => {
    let isInternalDrag = false
    let copiedNode = null
    let selection = null
    let selectedNode = null

    return new Plugin({
        props: {
            handlePaste(view, event) {
                const items = Array.from(event.clipboardData?.items || [])
                const { schema } = view.state

                event.preventDefault()
                items.forEach(async (item) => {
                    const image = item.getAsFile()

                    if (item.type.indexOf('image') === 0) {
                        event.preventDefault()

                        if (image) {
                            const tempDataSrc = (await blobToBase64(
                                image,
                            )) as string
                            const remoteid = await getRemoteStorageURL()
                            const node = schema.nodes.image.create({
                                src: tempDataSrc,
                                remoteid: remoteid,
                                draggable: true,
                            })
                            const transaction = view.state.tr.replaceSelectionWith(
                                node,
                            )
                            view.dispatch(transaction)
                            if (uploadImage) {
                                await uploadImageFunction({
                                    id: remoteid,
                                    image: tempDataSrc,
                                })
                            }
                        }
                    }
                })

                return false
            },
            handleDOMEvents: {
                dragstart(view, event) {
                    selection = view.state.selection
                    if (selection instanceof NodeSelection) {
                        selectedNode = selection.node
                        copiedNode = selectedNode.copy(selectedNode.attrs)
                    }
                    isInternalDrag = true
                    return false
                },
                drop(view, event) {
                    const { schema } = view.state

                    const coordinates = view.posAtCoords({
                        left: event.clientX,
                        top: event.clientY,
                    })
                    if (isInternalDrag) {
                        return
                    }

                    event.preventDefault()

                    const hasFiles = event.dataTransfer?.files?.length
                    let images = []
                    if (!hasFiles) {
                        const dataURI = event.dataTransfer?.getData('text/html')
                        const regex = /src\s*=\s*"(.+?)"/
                        const match = regex.exec(dataURI)

                        if (match && match[1]) {
                            images.push(match[1]) // This is the image URL.
                        }
                    } else {
                        images = Array.from(
                            event!.dataTransfer!.files,
                        ).filter((file) =>
                            [
                                'image/jpeg',
                                'image/png',
                                'image/gif',
                                'image/webp',
                                'image/svg+xml',
                            ].includes(file.type),
                        )
                    }

                    if (images.length === 0) {
                        return false
                    }

                    // event.preventDefault()

                    if (!isInternalDrag) {
                        images.forEach(async (image) => {
                            // If the image is a URL (string), fetch it first
                            if (typeof image === 'string') {
                                try {
                                    const response = await fetch(image)
                                    const blob = await response.blob()
                                    processBlob(blob)
                                } catch (error) {
                                    console.error(
                                        'Error fetching the image',
                                        error,
                                    )
                                }
                            } else if (image instanceof Blob) {
                                // If the image is a Blob or File
                                processBlob(image)
                            }

                            async function processBlob(blob) {
                                const tempDataSrc = (await blobToBase64(
                                    blob,
                                )) as string

                                const remoteUrl = await getRemoteStorageURL()

                                const node = schema.nodes.image.create({
                                    src: tempDataSrc,
                                    remoteid: remoteUrl,
                                })
                                const transaction = view.state.tr.insert(
                                    coordinates.inside === -1
                                        ? coordinates.pos
                                        : coordinates.inside,
                                    node,
                                )

                                view.dispatch(transaction)
                                view.focus()
                                view.dispatch(
                                    view.state.tr.setSelection(
                                        TextSelection.create(
                                            view.state.doc,
                                            coordinates.pos,
                                        ),
                                    ),
                                )
                                if (uploadImage) {
                                    await uploadImageFunction({
                                        id: remoteUrl,
                                        image: tempDataSrc,
                                    })
                                }
                            }
                        })
                    }
                    isInternalDrag = false
                    return false
                },
            },
        },
    })
}

async function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onloadend = function () {
            // The result contains the Base64 data URL
            resolve(reader.result)
        }
        reader.onerror = function (error) {
            reject(error)
        }
        reader.readAsDataURL(blob)
    })
}
