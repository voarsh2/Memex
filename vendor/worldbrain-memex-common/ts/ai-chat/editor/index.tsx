import React, { useEffect, useRef } from 'react'
import StarterKit from '@tiptap/starter-kit'
import styled, { css, keyframes } from 'styled-components'
import { useEditor, EditorContent, Extension } from '@tiptap/react'
import {
    ImageSupportInterface,
    UploadImageParams,
} from '../../image-support/types'
import { TipTapCustomImage } from '../../editor/extensions/imageUpload'
import selectedTextContextInsert from './extensions/selectedTextContextInsert/selectedTextContext'
import { PageContextInsertExtension } from './extensions/pageContextInsert/pageContextInsert'
import mediaRangeContextInsert from './extensions/mediaRangeContextInsert/mediaRangeContextInsert'
import { YoutubePlayer } from '../../services/youtube/types'
import Link from '@tiptap/extension-link'
import { interceptLinks } from '../../common-ui/utils/interceptVideoLinks'
import { youtubeTimestamp } from './extensions/youtubeTimestamp/youtubeTimestamp'
import Placeholder from '@tiptap/extension-placeholder'

export interface MemexAIqueryInstance {
    resetState?: () => void
    focus?: () => void
    setEditable?: (editable: boolean) => void
    checkIfHasContent?: () => Promise<boolean>
    updateContentExternally?: (content: string) => void
    addImageToEditor?: (image: string) => Promise<boolean>
    addSelectedTextToEditor?: (
        text: string,
        prompt?: string,
        instaExecutePrompt?: boolean,
    ) => Promise<boolean>
    addTextToEditor?: (text: string) => Promise<boolean>
    addPageUrlToEditor?: (
        url: string,
        prompt: string,
        instaExecutePrompt?: boolean,
    ) => Promise<boolean>
    sendOffUserPromptFromOutside?: () => Promise<void>
    addMediaRangeToEditor?: (
        from: number,
        to: number,
        url: string,
        instaExecutePrompt?: boolean,
    ) => Promise<boolean>
}

interface Props {
    getRootElement: () => HTMLElement
    imageSupport: ImageSupportInterface
    editorContent?: string
    sendOffUserPrompt?: (updateEditorContent: string) => Promise<boolean>
    updatePromptState?: (editorHTML: string) => void
    setEditorInstanceRef?: (instance: MemexAIqueryInstance) => void
    readOnly?: boolean
    placeholder?: string
    autoFocus?: boolean
    onClick?: React.MouseEventHandler
    sidebarEvents?: any
    currentAIResponse?: string
    moveToBottom?: boolean
    getYoutubePlayer?(): YoutubePlayer
    initialisePageContext?: boolean
    activeEditor?: boolean
    omitLocalFetch?: boolean
    setLocalFetchSetting?: () => void
    isLocalFetchEnabled?: boolean
    openImageInPreview: (imageSource: string) => Promise<void>
}

interface ExtendedImageCommands<ReturnType> {
    setImage: (options: {
        src: string
        alt?: string
        title?: string
        remoteid?: string
    }) => ReturnType
}

declare module '@tiptap/core' {
    interface Commands<ReturnType>
        extends Partial<Record<'image', ExtendedImageCommands<ReturnType>>> {}
}

const AIEditor = (props: Props) => {
    //////////////////////////////
    ///// EDITOR INIT /////
    //////////////////////////////
    const AIeditorRef = useRef<MemexAIqueryInstance>()
    let cmdKeyPressed = false // Global variable to track the cmd key
    let shiftKeyPressed = false // Global variable to track the cmd key

    const PreventEnter = Extension.create({
        addKeyboardShortcuts() {
            return {
                Enter: (event) => {
                    return true
                },
            }
        },
    })

    const editor = useEditor({
        extensions: [
            Link.configure({
                openOnClick: false,
                linkOnPaste: true,
                HTMLAttributes: {
                    href: null,
                },
            }),
            StarterKit,
            PreventEnter,
            selectedTextContextInsert,
            PageContextInsertExtension(
                () => props.setLocalFetchSetting,
                props.isLocalFetchEnabled,
                () => props.getRootElement,
                props.readOnly,
                { omitLocalFetch: props.omitLocalFetch },
            ),
            Placeholder.configure({
                placeholder: 'enter some text',
                emptyEditorClass: 'placeholder-empty',
                showOnlyCurrent: true,
            }),
            mediaRangeContextInsert,
            youtubeTimestamp(props.getYoutubePlayer),
            TipTapCustomImage(
                async () => await getUniqueRemoteImageId(props.imageSupport),
                async (params: UploadImageParams) =>
                    await props.imageSupport.uploadImage(params),
                true,
                async (imageSource: string) =>
                    await props.openImageInPreview(imageSource),
            ),
        ],
        onCreate: ({ editor }) => {
            if (props.readOnly != null) {
                editor?.setEditable(props.readOnly ?? true)
            }
            if (props.editorContent?.length > 0) {
                editor?.commands.setContent(props.editorContent ?? '')
            }

            editor?.commands.focus()
            AIeditorRef.current?.focus?.()
            editor.commands.setTextSelection(editor.state.selection.from + 1)

            editor.view.dom.addEventListener(
                'keydown',
                (event: KeyboardEvent) => {
                    event.stopPropagation()
                    if (event.key === 'Meta' || event.key === 'Control') {
                        cmdKeyPressed = true
                        event.preventDefault()
                        event.stopPropagation()
                    }
                    if (event.key === 'Shift') {
                        shiftKeyPressed = true
                        event.preventDefault()
                        event.stopPropagation()
                    }
                    if (cmdKeyPressed && event.key === 'Enter') {
                        if (editor.state.doc.textContent.length > 0) {
                            event.preventDefault()
                            event.stopImmediatePropagation()
                            sendOffUserPrompt(editor)
                        }
                        // You can add your logic for saving content here if needed
                    } else if (shiftKeyPressed && event.key === 'Enter') {
                        event.stopPropagation()
                    } else if (event.key === 'Enter') {
                        if (editor.state.doc.textContent.length > 0) {
                            event.preventDefault()
                            event.stopImmediatePropagation()
                            sendOffUserPrompt(editor)
                        }
                        // You can add your logic for saving content here if needed
                    }
                },
            )
            editor.view.dom.addEventListener(
                'keyup',
                (event: KeyboardEvent) => {
                    if (event.key === 'Meta' || event.key === 'Control') {
                        cmdKeyPressed = false
                    }
                    if (event.key === 'Shift') {
                        shiftKeyPressed = false
                    }

                    event.stopPropagation()
                    event.stopImmediatePropagation()
                },
            )
        },
        onUpdate: () => updatePromptState(),
        editorProps: {
            handleKeyDown: (view, event) => {
                event.stopPropagation()
                if (event.key === 'Enter') {
                    event.preventDefault() // Prevent default action of the event
                }
            },
        },
    })

    //////////////////////////////
    ///// EDITOR STATES /////
    //////////////////////////////

    useEffect(() => {
        props.setEditorInstanceRef?.(AIeditorRef.current)

        AIeditorRef.current = {
            resetState: async () => {
                editor.commands.clearContent()
                editor.commands.focus()
            },
            addSelectedTextToEditor: async (
                selectedText: string,
                prompt: string,
                instaExecutePrompt?: boolean,
            ) => {
                const selectedTextText = selectedText
                editor.commands.insertContentAt(
                    editor.state.selection.anchor,
                    `<div class="selectedText-context-insert">${selectedTextText}</div><p></p>`,
                    { updateSelection: false },
                )
                editor.commands.focus()
                editor.commands.insertContent(prompt)
                editor.commands.setTextSelection(
                    editor.state.selection.from + 1,
                )
                if (instaExecutePrompt) {
                    sendOffUserPrompt(editor)
                    editor.commands.clearContent()
                }
                return true
            },
            addMediaRangeToEditor: async (
                from: number,
                to: number,
                prompt: string,
                instaExecutePrompt?: boolean,
            ) => {
                editor.commands.insertContentAt(
                    editor.state.selection.anchor,
                    `<mediarange-context-insert from="${from}" to="${to}" url="${window.location.href}"></mediarange-context-insert><p></p>`,
                    { updateSelection: false },
                )

                editor.commands.insertContent(prompt ?? '')
                editor.commands.focus()
                editor.commands.setTextSelection(
                    editor.state.selection.from + 1,
                )

                if (instaExecutePrompt) {
                    sendOffUserPrompt(editor)
                }

                return true
            },
            addTextToEditor: async (text: String) => {
                editor.commands.insertContent(text)
                editor.commands.focus()
                return true
            },
            addImageToEditor: async (image: string) => {
                const imageId = await getUniqueRemoteImageId(props.imageSupport)
                editor.commands.focus()
                const params = {
                    id: imageId,
                    image: image,
                    normalizedPageUrl: window.location.href,
                }

                const editorWasEmpty = editor.isEmpty

                editor
                    .chain()
                    .setImage({
                        src: image,
                        remoteid: imageId,
                    } as any)
                    .run()

                if (editorWasEmpty) {
                    editor
                        .chain()
                        .insertContent(
                            '<p>Extract the text from this image</p>',
                        )
                        .run()
                }
                await props.imageSupport.uploadImage(params)
                return true
            },
            addPageUrlToEditor: async (
                url: String,
                prompt: string,
                instaExecutePrompt?: boolean,
            ) => {
                const displayRemoveButton = !props.readOnly

                editor.commands.insertContentAt(
                    editor.state.selection.anchor,
                    `<page-context-insert displayRemoveButton="${displayRemoveButton} "pageUrl="${url}"></page-context-insert><p></p>`,
                    { updateSelection: true },
                )

                if (prompt) {
                    editor.commands.insertContentAt(
                        editor.state.selection.anchor,
                        prompt,
                        { updateSelection: true },
                    )
                }

                if (instaExecutePrompt) {
                    sendOffUserPrompt(editor)
                } else {
                    editor.commands.focus()
                }
                return true
            },
            sendOffUserPromptFromOutside: async () => {
                sendOffUserPrompt(editor)
            },
            focus: async () => {
                if (!editor) {
                    return
                }
                editor.commands.focus(1)
            },
        }

        if (props.readOnly) {
            let content = props.editorContent
            if (editor) {
                editor.commands.setContent(content)
            }
        }

        // Cleanup the event listener on component unmount
        return () => {}
    }, [editor, props, props.isLocalFetchEnabled]) // Ensure the effect runs when props change

    //////////////////////////////
    ///// FUNCTIONS /////
    //////////////////////////////

    function updatePromptState() {
        if (editor) {
            const currentHTML = editor?.getHTML()
            props.updatePromptState?.(currentHTML)
        }
    }

    async function sendOffUserPrompt(editor) {
        return await props.sendOffUserPrompt(editor.getHTML())
    }

    //////////////////////////////
    ///// RENDERER /////
    //////////////////////////////

    return (
        <>
            <EditorContainer
                onClick={(event: any) => {
                    if ((event.target as HTMLElement).nodeName === 'A') {
                        event.preventDefault()
                        interceptLinks(event, 'in-page', props.getYoutubePlayer)
                        event.stopPropagation()
                    }
                }}
                readOnly={props.readOnly}
            >
                <EditorContent
                    lang="en"
                    className="ProseMirrorContainer"
                    editor={editor}
                />
            </EditorContainer>
        </>
    )
}

///////////////////////////////
////  HELPER FUNCTIONS ///////
/////////////////////////////
async function getUniqueRemoteImageId(imageSupport: ImageSupportInterface) {
    const id = await imageSupport.generateImageId()
    return id
}

///////////////////////////////
////  STYLES           ///////
/////////////////////////////

const EditorContainer = styled.div<{
    isRibbonCommentBox?: boolean
    isEmpty?: boolean
    readOnly?: boolean
    truncateEditor?: boolean
    height?: string
}>`
    position: relative;
    display: flex;
    flex-direction: column;

    ${(props) =>
        props.height &&
        css`
            height: ${props.height};
        `}
    ${(props) =>
        props.truncateEditor &&
        css`
            max-height: 400px;
            height: fit-content;
            overflow: hidden;
        `}

    ${(props) =>
        props.readOnly &&
        css`
            background: transparent;
            outline: none;
            margin: 0px;

            &:focus-within {
                outline: none;
            }

            .remove-context-button {
                display: none;
            }
        `}


    // General Editor Stylings
    min-height: 100px;
    border-radius: 8px;
    min-height: 30px;
    width: fill-available;
    box-sizing: border-box;
    transition: height 150ms ease-in-out;
    outline: none;

    // Font Base Styles
    color: ${(props) => props.theme.colors.greyScale7};
    line-height: 22px;
    word-break: break-word;
    hyphens: none;
    font-size: 14px;
    letter-spacing: 0.8px;
    font-weight: ${(props) => (props.theme.variant === 'light' ? 400 : 400)};

    // Wikilinks
    .memex-wikilink {
        color: ${(props) => props.theme.colors.white};
    }

    .memex-wikilink-delimiter {
        color: ${(props) => props.theme.colors.greyScale4};
    }
    // Element Type STyles

    .ProseMirrorContainer {
        ${(props) =>
            props.height &&
            css`
                height: ${props.height};
            `}
        flex: 1;

        font-family: 'Satoshi', sans-serif;
        font-feature-settings: 'pnum' on, 'lnum' on, 'case' on, 'ss03' on,
            'ss04' on, 'liga' off;
        min-height: fit-content;
        resize: vertical;
        font-family: 'Satoshi', sans-serif;
        font-feature-settings: 'pnum' on, 'lnum' on, 'case' on, 'ss03' on,
            'ss04' on, 'liga' off;
        width: 100%;
        color: ${(props) => props.theme.colors.white};
        display: flex;
        flex-direction: column-reverse;

        scrollbar-width: none;

        outline: none;

        &::-webkit-scrollbar {
            display: none;
        }

        .ProseMirror {
            outline: none;
            padding: 10px 10px;
            width: fill-available;
            border-radius: 3px;
            min-height: fit-content;
            white-space: pre-wrap;
            overflow: hidden;
            outline: none;
            flex: 1;
        }
        .ProseMirror p.placeholder-empty:first-child::before {
            content: 'Type a prompt...';
            float: left;
            color: #adb5bd;
            pointer-events: none;
            height: 0;
        }

        // Links

        & a {
            color: ${(props) => props.theme.colors.prime1};
            text-decoration: none;

            &:visited {
                color: ${(props) => props.theme.colors.prime1};
            }
            &:hover {
                text-decoration: underline;
            }
        }

        // Images
        & img {
            max-width: fill-available;
            width: auto;
            height: auto;
            border: 1px solid ${(props) => props.theme.colors.greyScale3};
            border-radius: 6px;
            max-height: 400px;
            background: #f1f1f1;
        }

        & * {
            line-height: 22px;
            word-break: break-word;
            hyphens: none;
            letter-spacing: 0.8px;

            font-size: 14px;
        }

        & sup {
            vertical-align: baseline;
        }

        // Tables
        .table-container {
            border-radius: 8px;
            border: 1px solid ${(props) => props.theme.colors.greyScale2};
        }

        & table {
            width: fit-available;
            border-spacing: 0px;
            max-width: 100%;
            width: fill-available;
            border-collapse: collapse;

            & * {
                padding-top: unset;
            }
        }

        & tbody {
            background: ${(props) => props.theme.colors.greyScale1_5};
        }

        & td {
            border: 1px solid ${(props) => props.theme.colors.greyScale2};
            border: 1px solid ${(props) => props.theme.colors.greyScale2};
            padding: 8px 10px;
            text-align: left;
            vertical-align: middle;
            font-weight: 300;
            color: ${(props) => props.theme.colors.greyScale6};
        }

        & th {
            border: 1px solid ${(props) => props.theme.colors.greyScale2};
            padding: 8px 10px;
            text-align: left;
            vertical-align: middle;
            background-color: ${(props) =>
                props.theme.variant === 'dark'
                    ? props.theme.colors.greyScale3 + 60
                    : props.theme.colors.greyScale2};
            font-weight: 500;
        }

        & tr {
            width: fill-available;
            &:first-child {
                & *:first-child {
                    border-left: none;
                    border-top-left-radius: 7px;
                }

                & * {
                    border-top: none;
                }

                & *:last-child {
                    border-left: none;
                    border-top-right-radius: 7px;
                }
            }

            *:first-child {
                border-left: none;
            }
            *:last-child {
                border-right: none;
            }

            &:last-child {
                & *:first-child {
                    border-left: none;
                    border-bottom-left-radius: 7px;
                }

                & * {
                    border-bottom: none;
                }

                & *:last-child {
                    border-right: none;
                    border-bottom-right-radius: 7px;
                }
            }
        }

        // Special Syntax
        & blockquote {
            border-left: #5cd9a6 3px solid;
            margin-inline-start: 10px;
            padding-left: 10px;
        }

        & code {
            font-size: inherit;
            padding: 2px 2px 1px;
            border-radius: 3px;
            border: 1px solid ${(props) => props.theme.colors.greyScale3};
            background-color: ${(props) => props.theme.colors.greyScale2};
            color: ${(props) => props.theme.colors.greyScale6};
            font-family: 'Courier New' !important;
            white-space: pre-line;

            & * {
                font-family: 'Courier New' !important;
            }
        }

        & pre {
            width: fill-available;
            border-radius: 3px;
            border: 1px solid ${(props) => props.theme.colors.greyScale3};
            background-color: ${(props) => props.theme.colors.greyScale2};
            color: ${(props) => props.theme.colors.greyScale6};
            padding: 10px;
            font-family: 'Courier New' !important;
            overflow: scroll;

            & code {
                width: 100%;
                padding: unset;
                border: none;
                border-radius: unset;
                background-color: unset;
                color: inherit;
                white-space: pre-line;
            }
            & * {
                font-family: 'Courier New' !important;
            }
        }

        // Highlights
        strong {
            font-weight: 700 !important;

            .inHighlight-highlight {
                & strong {
                    font-weight: 700 !important;
                }
            }
        }

        .inHighlight-highlight {
            background-color: #6ae394 !important;

            & strong {
                font-weight: 700;
            }
            & i {
                font-weight: 700;
            }
        }

        // Apply to everything

        & > * {
            & > * {
                &:first-child {
                    margin-block-start: 0em !important;
                }
            }
        }

        & > * {
            & > * {
                &:last-child {
                    margin-block-end: 0em !important;
                }
            }
        }

        // SPECIAL CSS RULES

        ${(props) =>
            props.isEmpty &&
            css`
                background-color: ${(props) => props.theme.colors.greyScale2};
                height: 5px;
                border-radius: 8px;
                &:hover {
                    background-color: ${(props) =>
                        props.theme.colors.greyScale3};
                }
            `}

        /// Math
            .Tiptap-mathematics-editor {
            background: #202020;
            color: #fff;
            font-family: monospace;
            padding: 0.2rem 0.5rem;
        }

        .Tiptap-mathematics-render {
            padding: 0 0.25rem;

            &--editable {
                cursor: pointer;
                transition: background 0.2s;

                &:hover {
                    background: ${(props) => props.theme.colors.greyScale3};
                }
            }
        }

        .Tiptap-mathematics-editor,
        .Tiptap-mathematics-render {
            border-radius: 0.25rem;
            display: inline-block;
        }

        .katex-html {
            display: none;
        }
    }
`
export default AIEditor
