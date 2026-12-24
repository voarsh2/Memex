import React, { useRef, useEffect, useState } from 'react'
import styled, { css, keyframes } from 'styled-components'
import { marked } from 'marked'
import {
    useEditor,
    EditorContent,
    Mark,
    Extension,
    Editor,
} from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Typography from '@tiptap/extension-typography'
import Placeholder from '@tiptap/extension-placeholder'
import Link from '@tiptap/extension-link'
import { WikiLinks } from './extensions/wikiLinks'

import { Table } from '@tiptap/extension-table'
import TableCell from '@tiptap/extension-table-cell'
import TableHeader from '@tiptap/extension-table-header'
import TableRow from '@tiptap/extension-table-row'
import CodeBlock from '@tiptap/extension-code-block'
import Heading from '@tiptap/extension-heading'
import Highlight from '@tiptap/extension-highlight'
import Image from '@tiptap/extension-image'
import { getAnnotationVideoLink, getVideoLinkInfo } from './utils'
import Icon from '../common-ui/components/icon'
import { TooltipBox } from '../common-ui/components/tooltip-box'
import { YoutubePlayer } from '../services/youtube/types'
import { PopoutBox } from '../common-ui/components/popout-box'
import TextField from '../common-ui/components/text-field'
import QuickTutorial from './components/QuickTutorial'
import Dropcursor from '@tiptap/extension-dropcursor'
import {
    ImageSupportInterface,
    UploadImageParams,
} from '../image-support/types'

import { TipTapCustomImage } from './extensions/imageUpload'
import { NoNewLine } from './extensions/noNewLine'
import { interceptLinks } from '../common-ui/utils/interceptVideoLinks'
import debounce from 'lodash/debounce'
import replaceImgSrcWithFunctionOutputBrowser, {
    replaceImgSrcWithRemoteIdBrowser,
} from '../annotations/replaceImgSrcWithCloudAddressBrowser'
import { TextSelection } from '@tiptap/pm/state'
import {
    clearEditorContent,
    replaceEditorContent,
} from './content'

export interface MemexEditorInstance {
    resetState: () => void
    focus: () => void
    insertContentAt: (pos, content) => void
    insertWikiLink: (pos, content) => void
    addYoutubeTimestamp: () => void
    addYoutubeTimestampWithText: (text, showLoadingSpinner?) => Promise<boolean>
    addVideoSnapshotToEditor: (imageData) => void
    addImageToEditor: (imageData) => void
    setEditable: (editable: boolean) => void
    checkIfHasContent: () => Promise<boolean>
    checkIfReady: () => Promise<boolean>
    updateContentExternally: (content: string) => void
}

interface Props {
    markdownContent: string
    readOnly?: boolean
    promptPlaceholder?: string
    onKeyDown?: React.KeyboardEventHandler
    onContentUpdate?: (markdownContent: string, position: number) => void
    setEditorInstanceRef?: (instance: MemexEditorInstance) => void
    toggleMarkdownHelp?: () => void
    isRibbonCommentBox?: boolean
    autoFocus?: boolean
    expand?: boolean
    isDarkMode?: boolean
    getYoutubePlayer?(): YoutubePlayer
    onClick?: React.MouseEventHandler
    removeNoteFromSpace?: any
    addNoteToSpace?: any
    sidebarEvents?: any
    getRootElement: () => HTMLElement
    imageSupport: ImageSupportInterface
    slimEditorActions?: boolean
    editable?: boolean
    height?: string
    setEditing?: React.MouseEventHandler | ((isEditing: boolean) => void)
    setDebouncingSaveBlock?: (isDebouncing: boolean) => void
    updateSpacesSearchSuggestions?: (searchTerm: string) => void
    spaceSearchSuggestions?: SpaceSearchSuggestion[]
    selectSpace?: (spaceId: number) => void
    addNewSpaceViaWikiLinks?: (spaceName: string) => void
    contextLocation?: 'in-page' | 'webUI' | 'dashboard'
    defaultMinimized?: boolean
    searchTerms?: string[]
    openImageInPreview: (imageSource: string) => Promise<void>
}

const detectVideoPlayeronPage = () => {
    const video = document.getElementsByTagName('video')[0]
    const player = document.getElementById('player')

    if (video || player) {
        return true
    }
}

export interface SpaceSearchSuggestion {
    id: number
    name: string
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
    interface Commands<ReturnType> extends Partial<
        Record<'image', ExtendedImageCommands<ReturnType>>
    > {}
}

const MemexEditor = (props: Props) => {
    const [showImageModal, setShowImageModal] = useState(null)
    const [imageURL, setImageUrl] = useState(null)
    const [showQuickTutorial, setShowQuickTutorial] = useState(null)
    // const [lastChangeCharacterRange, setLastChangeCharacterRange] = useState([
    //     null,
    //     null,
    // ])
    const [showSpacesSelector, setShowSpacesSelector] = useState([null, null])
    const showSpacesSelectorRef = useRef(showSpacesSelector)
    const [confirmViaSpaceKey, setConfirmViaSpaceKey] = useState(null)
    const confirmViaSpaceKeyRef = useRef(confirmViaSpaceKey)

    const [spacesSearchTerm, setSpacesSearchTerm] = useState(null)
    const [lastMouseDownTimestamp, setLastMouseDownTimestamp] = useState(0)
    const [truncateEditor, setTruncateEditor] = useState(null)
    const [selectedSpaceIndex, setSelectedSpaceIndex] = useState(null)
    const [spaceSelectorTriggerUsed, setSpaceSelectorTriggerUsed] =
        useState(null)

    const memexEditorRef = useRef<MemexEditorInstance>()
    const editorContainerRef = useRef<HTMLDivElement>()
    const [editable, setEditable] = useState(props.editable)
    const imageModalButtonRef = useRef<HTMLDivElement>()
    const quickTutorialButtonRef = useRef<HTMLDivElement>()
    // This flag must survive parent re-renders. The sidebar updates its
    // container state on every editor change, and a render-local variable
    // would be reset before checkIfHasContent() is called.
    const finishedLoading = useRef(false)

    let cursorposition: number
    let cmdKeyPressed = false // Global variable to track the cmd key

    const renderer = {
        image(url) {
            return `![](${url})`
        },
    }

    // Define a threshold for what is considered a "double click" in milliseconds
    const doubleClickThreshold = 300 // 300ms

    const handleMouseDown = (event: any) => {
        const now = Date.now()
        if (now - lastMouseDownTimestamp <= doubleClickThreshold) {
            // Detected a double click
            if (!editable) {
                props.setEditing(event)
            }
            // Reset the timestamp to prevent triple clicks from being recognized as another double click
            setLastMouseDownTimestamp(0)
        } else {
            // Update the last mousedown timestamp
            setLastMouseDownTimestamp(now)
        }
    }

    marked.use({ renderer })

    const InsertYoutubeLink = Link.extend({
        addKeyboardShortcuts() {
            const execute = () => {
                const linkInfo = getVideoLinkInfo({
                    youtubePlayer: props.getYoutubePlayer(),
                })
                const content = getAnnotationVideoLink(linkInfo)
                return this.editor
                    .chain()
                    .insertContent(marked.parseInline(content) + ' ')
                    .run()
            }

            return {
                'Mod-y': execute,
                'Alt-w': execute,
                'Mod-w': execute,
            }
        },
        addOptions() {
            return {
                openOnClick: false,
                linkOnPaste: true,
                HTMLAttributes: { href: null },
                isAllowedUri: (url: string) => true,
                shouldAutoLink: (url) => true,
                autolink: true,
                protocols: ['http', 'https'],
                defaultProtocol: 'https',
                validate: (url: string) => /^https?:\/\/ /.test(url),
            }
        },
    })

    const LoadingMark = Mark.create({
        name: 'loadingMark',
        parseHTML() {
            return [{ tag: 'span[loading-mark]' }]
        },
        renderHTML() {
            return ['span', { 'loading-mark': 'true' }, 0]
        },
    })

    async function getUniqueRemoteImageId() {
        const id = await props.imageSupport.generateImageId()

        return id
    }

    const debouncedOnUpdate = debounce(async ({ editor }) => {
        let markdownContent = editor.getHTML()

        markdownContent = markdownContent
            ?.replace(/^<p><\/p>/, '')
            ?.replace(/<p><\/p>$/, '')

        if (
            markdownContent !== props.markdownContent ||
            markdownContent === ''
        ) {
            props.onContentUpdate(
                markdownContent,
                editor.state.selection.anchor,
            )
        }

        props.setDebouncingSaveBlock(false)
    }, 200) // 200ms wait time

    const debouncedUpdateSpacesSearchSuggestions = debounce(
        (newSearchTerm: string) => {
            props.updateSpacesSearchSuggestions(newSearchTerm)
        },
        150,
    )

    // Wrap the debounced function to set isDebouncing to true when an update starts
    const handleUpdate = ({ editor }) => {
        props.setDebouncingSaveBlock(true)
        debouncedOnUpdate({ editor })
    }

    const WikiLinksNavigation = Extension.create({
        addKeyboardShortcuts() {
            return {
                Enter: (event) => {
                    if (showSpacesSelectorRef.current[0] != null) {
                        handleKeyDownRef.current(event, this.editor.view)
                        return true
                    } else {
                        return false
                    }
                },
                Escape: (event) => {
                    if (showSpacesSelectorRef.current[0] != null) {
                        handleKeyDownRef.current(event, this.editor.view)
                        return true
                    } else {
                        return false
                    }
                },
                ArrowDown: (event) => {
                    if (showSpacesSelectorRef.current[0] != null) {
                        handleKeyDownRef.current(event, this.editor.view)
                        return true
                    } else {
                        return false
                    }
                },
                ArrowUp: (event) => {
                    if (showSpacesSelectorRef.current[0] != null) {
                        handleKeyDownRef.current(event, this.editor.view)
                        return true
                    } else {
                        return false
                    }
                },
            }
        },
    })

    const editor = useEditor({
        editable: editable,
        extensions: [
            Link.configure({
                openOnClick: false,
                linkOnPaste: true,
                HTMLAttributes: {
                    href: null,
                },
            }),
            StarterKit.configure({
                heading: false,
            }),
            Highlight.configure({
                HTMLAttributes: {
                    class: 'inHighlight-highlight',
                },
            }),
            Dropcursor.configure({
                color: '#616069',
                width: 4,
            }),
            Typography,
            CodeBlock.configure({
                HTMLAttributes: {
                    class: 'CodeBlock',
                },
            }),
            Heading.configure({
                levels: [1, 2],
            }),
            InsertYoutubeLink,
            Placeholder.configure({
                emptyEditorClass: 'placeholder-empty',
                placeholder: props.promptPlaceholder,
                showOnlyWhenEditable: false,
            }),
            Image,
            // Mathematics.configure({
            //     katexOptions: {
            //         output: 'mathml',
            //         maxSize: 300,
            //         leqno: true,
            //     },
            // }),
            LoadingMark,
            NoNewLine,
            TipTapCustomImage(
                async () => await getUniqueRemoteImageId(),
                async (params: UploadImageParams) =>
                    await props.imageSupport.uploadImage(params),
                false,
                async (imageSource: string) =>
                    await props.openImageInPreview(imageSource),
            ),
            WikiLinksNavigation,
            WikiLinks,
            Table,
            TableCell,
            TableHeader,
            TableRow,
        ],
        onCreate: ({ editor }) => {
            setEditable(props.editable)
            if (!props.editable && props.searchTerms?.length > 0) {
                const searchTerms = props.searchTerms
                const htmlContent = props.markdownContent

                // Ensure the editor content is set to the current HTML content
                replaceEditorContent(editor, htmlContent)

                // Apply highlighting to each search term
                searchTerms.forEach((term) => {
                    const escapedTerm = term.replace(
                        /[-\/\\^$*+?.()|[\]{}]/g,
                        '\\$&',
                    )
                    const regex = new RegExp(escapedTerm, 'gi')

                    editor.state.doc.descendants((node, pos) => {
                        if (node.isText) {
                            let match
                            while ((match = regex.exec(node.text)) !== null) {
                                const from = pos + match.index
                                const to = from + match[0].length
                                const transaction = editor.state.tr.addMark(
                                    from,
                                    to,
                                    editor.schema.marks.highlight.create(),
                                )
                                editor.view.dispatch(transaction)
                            }
                        }
                    })
                })
            } else {
                if (props.markdownContent) {
                    let oldMarkdownTranslated = props.markdownContent
                    if (!props.markdownContent?.startsWith('<div>')) {
                        oldMarkdownTranslated = marked.parseInline(
                            props.markdownContent,
                        )
                    }
                    oldMarkdownTranslated =
                        replaceImgSrcWithFunctionOutputBrowser(
                            oldMarkdownTranslated,
                            process.env.NODE_ENV,
                        )

                    replaceEditorContent(editor, oldMarkdownTranslated)

                    if (editor.state.doc.textContent.length > 500) {
                        setTruncateEditor(true)
                    }
                }

                editor.view.dom.addEventListener(
                    'keydown',
                    (event: KeyboardEvent) => {
                        if (event.key === 'Meta' || event.key === 'Control') {
                            cmdKeyPressed = true
                        }

                        if (cmdKeyPressed && event.key !== 'Enter') {
                            event.stopPropagation()
                            event.stopImmediatePropagation()
                            // You can add your logic for saving content here if needed
                        }
                    },
                )

                // Add keyup listener to reset the cmdKeyPressed flag
                editor.view.dom.addEventListener(
                    'keyup',
                    (event: KeyboardEvent) => {
                        event.stopPropagation()
                        event.stopImmediatePropagation()
                        if (event.key === 'Meta' || event.key === 'Control') {
                            cmdKeyPressed = false
                        }
                        event.stopPropagation()
                        event.stopImmediatePropagation()
                    },
                )

                if (props.autoFocus && editable) {
                    editor?.commands.focus()
                }
            }
            finishedLoading.current = true
        },
        onUpdate: handleUpdate,
        editorProps: {
            // handleClick: (view, pos, event) => {
            //     if ((event.target as HTMLElement).nodeName === 'A') {
            //         event.stopPropagation()
            //         event.preventDefault()
            //         interceptLinks(event, 'in-page', props.getYoutubePlayer)
            //     }

            //     return null
            // },
            handleKeyDown: (view, event) => {
                const metaKeyPressed =
                    navigator.platform === 'MacIntel'
                        ? event.metaKey
                        : event.ctrlKey

                if (handleKeyDownRef.current) {
                    handleKeyDownRef.current(view, event)
                }

                if (props.onKeyDown) {
                    if (
                        event.key === 'Escape' &&
                        showSpacesSelectorRef.current[0] != null
                    ) {
                        return null
                    } else {
                        props.onKeyDown(event as any)
                    }
                }
                return null
            },
        },
    })

    const handleKeyDownRef = useRef<(view: any, event: KeyboardEvent) => void>() // Step 1

    handleKeyDownRef.current = (view, event) => {
        if (
            event instanceof KeyboardEvent &&
            props.updateSpacesSearchSuggestions
        ) {
            if (
                (event.key === ' ' && spacesSearchTerm == null) ||
                (event.key === '#' &&
                    spaceSelectorTriggerUsed === '#' &&
                    spacesSearchTerm == null)
            ) {
                resetSpaceSelector()
                return
            }
            if (event.key === '#' && showSpacesSelector[0] == null) {
                props.updateSpacesSearchSuggestions('')
                setSelectedSpaceIndex(0)
                if (view) {
                    const { state } = view
                    const { selection } = state
                    const coords = view.coordsAtPos(selection.$anchor.pos)
                    setShowSpacesSelector([coords.left, coords.top])
                }
                setSpaceSelectorTriggerUsed('#')
            }
            if (event.key === '[') {
                props.updateSpacesSearchSuggestions('')
                setSelectedSpaceIndex(0)
                if (view) {
                    const { state } = view
                    const { selection } = state
                    const coords = view.coordsAtPos(selection.$anchor.pos)
                    setShowSpacesSelector([coords.left, coords.top])
                    setSpaceSelectorTriggerUsed('[')
                }
                setTimeout(
                    () =>
                        memexEditorRef.current.insertWikiLink(
                            view.state.selection.anchor,
                            ']',
                        ),
                    10,
                )
            }
            let newSearchTerm
            if (showSpacesSelector[0] != null) {
                if (
                    event.key === 'ArrowDown' &&
                    selectedSpaceIndex + 1 < props.spaceSearchSuggestions.length
                ) {
                    setSelectedSpaceIndex(selectedSpaceIndex + 1)
                } else if (
                    event.key === 'ArrowUp' &&
                    selectedSpaceIndex + 1 >= 0
                ) {
                    setSelectedSpaceIndex(selectedSpaceIndex - 1)
                } else if (event.key === 'Backspace') {
                    let cursorPosition = view.state.selection.anchor
                    if (event.altKey) {
                        // Check if Option (Alt) key is pressed along with Backspace
                        // Assuming cursorPosition is the current position of the cursor within spacesSearchTerm
                        const substringUpToCursor = spacesSearchTerm.slice(
                            0,
                            cursorPosition,
                        )

                        // Find the index of the last space character before the cursor to determine the last word boundary
                        const lastSpaceIndexBeforeCursor =
                            substringUpToCursor.lastIndexOf(' ')

                        if (lastSpaceIndexBeforeCursor !== -1) {
                            // If there's a space, delete up to the last space (exclusive) before the cursor
                            newSearchTerm =
                                spacesSearchTerm.slice(
                                    0,
                                    lastSpaceIndexBeforeCursor,
                                ) + spacesSearchTerm.slice(cursorPosition)
                            // Update cursor position to the position of the last space
                            cursorPosition = lastSpaceIndexBeforeCursor
                        } else {
                            // If there's no space before the cursor, clear the part of the term before the cursor
                            newSearchTerm =
                                spacesSearchTerm.slice(cursorPosition)
                            // Cursor moves to the start
                            cursorPosition = 0
                        }
                    } else if (
                        spacesSearchTerm &&
                        spacesSearchTerm?.length > 0
                    ) {
                        // Shorten the search term by removing the last character
                        newSearchTerm = spacesSearchTerm.slice(0, -1)
                        // Update the search suggestions based on the new search term
                        debouncedUpdateSpacesSearchSuggestions(newSearchTerm)
                        // Update the state to reflect the new search term
                        setSpacesSearchTerm(newSearchTerm)
                    }
                    // Prevent the default backspace behavior to avoid deleting any additional content
                    setSpacesSearchTerm(newSearchTerm)
                } else if (
                    !event.ctrlKey &&
                    !event.metaKey &&
                    !event.altKey &&
                    event.key !== 'Enter' &&
                    event.key !== 'ArrowDown' &&
                    event.key !== 'ArrowUp' &&
                    event.key !== 'ArrowLeft' &&
                    event.key !== 'ArrowRight' &&
                    event.key !== 'Shift' &&
                    event.key !== 'Escape' &&
                    event.key !== ' ' &&
                    event.key !== 'Delete'
                ) {
                    setConfirmViaSpaceKey(false)
                    confirmViaSpaceKeyRef.current = false
                    newSearchTerm =
                        /^[a-zA-Z0-9!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]+$/.test(
                            event.key,
                        )
                            ? spacesSearchTerm != null
                                ? spacesSearchTerm + event.key
                                : event.key
                            : spacesSearchTerm

                    debouncedUpdateSpacesSearchSuggestions(newSearchTerm)
                    setSelectedSpaceIndex(0)
                    setSpacesSearchTerm(newSearchTerm)
                } else if (event.key === 'Enter') {
                    if (showSpacesSelectorRef.current[0] != null) {
                        event.preventDefault()
                        event.stopPropagation()
                    }
                    let spaceName = ''

                    if (props.spaceSearchSuggestions.length > 0) {
                        props.selectSpace(
                            props.spaceSearchSuggestions[selectedSpaceIndex].id,
                        )

                        spaceName =
                            props.spaceSearchSuggestions[selectedSpaceIndex]
                                .name
                    } else {
                        props.addNewSpaceViaWikiLinks(spacesSearchTerm)
                        spaceName = spacesSearchTerm
                    }

                    insertWikiLinkOnSpaceAdd(
                        event,
                        editor,
                        spaceSelectorTriggerUsed,
                        spaceName,
                    )
                } else if (event.key === 'Escape') {
                    event.stopImmediatePropagation()
                    event.stopPropagation()
                    event.preventDefault()
                    resetSpaceSelector()
                } else if (event.key === ' ') {
                    if (
                        spaceSelectorTriggerUsed === '#' &&
                        spacesSearchTerm == null
                    ) {
                        resetSpaceSelector()
                        return
                    }
                    // if the search term is the same than the first suggestion, immediately save it

                    let newSearchTerm = spacesSearchTerm + event.key
                    debouncedUpdateSpacesSearchSuggestions(newSearchTerm)
                    setSelectedSpaceIndex(0)
                    setSpacesSearchTerm(newSearchTerm)

                    // when the user presses the space key after a hashtag for the first time, set the confirmation
                    // for the next space key to be pressed to confirm the new space
                    if (
                        spaceSelectorTriggerUsed === '#' &&
                        props.spaceSearchSuggestions.length === 0 &&
                        spacesSearchTerm.length > 0 &&
                        !confirmViaSpaceKeyRef.current
                    ) {
                        setConfirmViaSpaceKey(true)
                        confirmViaSpaceKeyRef.current = true
                        return
                    }

                    // if there are matching entries in the suggestions have the first item be immediately selected

                    if (
                        spaceSelectorTriggerUsed === '#' &&
                        props.spaceSearchSuggestions.length > 0 &&
                        spacesSearchTerm.trim().toLowerCase() ===
                            props.spaceSearchSuggestions[0].name
                                .trim()
                                .toLowerCase()
                    ) {
                        event.preventDefault()
                        props.selectSpace(props.spaceSearchSuggestions[0].id)
                        insertWikiLinkOnSpaceAdd(
                            event,
                            editor,
                            spaceSelectorTriggerUsed,
                            props.spaceSearchSuggestions[0].name,
                        )
                        resetSpaceSelector()
                        return
                    }

                    // if there are no matches and its a new space, add it with the classic way

                    if (
                        spacesSearchTerm.length &&
                        confirmViaSpaceKeyRef.current === true
                    ) {
                        event.preventDefault()
                        insertWikiLinkOnSpaceAdd(
                            event,
                            editor,
                            spaceSelectorTriggerUsed,
                            spacesSearchTerm.trim(),
                        )
                        props.addNewSpaceViaWikiLinks(spacesSearchTerm)
                        resetSpaceSelector()
                        return
                    }

                    // if there is no matching entry in the suggestions, make user press Space again to confirm the new space
                }
            }
        }
    }

    const resetSpaceSelector = async () => {
        setSpacesSearchTerm(null)
        setSpaceSelectorTriggerUsed(null)
        setSelectedSpaceIndex(0)
        setConfirmViaSpaceKey(false)
        confirmViaSpaceKeyRef.current = false
        debouncedUpdateSpacesSearchSuggestions('')

        // is here bc of a race condition with the "enter" key, which triggers the resetSpaceSelector function
        await new Promise((resolve) => setTimeout(resolve, 50))
        editor.commands.focus()
        setShowSpacesSelector([null, null])
    }

    const selectSpace = (event) => {
        if (showSpacesSelectorRef.current[0] != null) {
            event.preventDefault()
            event.stopPropagation()
        }
        let spaceName = ''

        if (props.spaceSearchSuggestions.length > 0) {
            props.selectSpace(
                props.spaceSearchSuggestions[selectedSpaceIndex].id,
            )

            spaceName = props.spaceSearchSuggestions[selectedSpaceIndex].name
        } else {
            props.addNewSpaceViaWikiLinks(spacesSearchTerm)
            spaceName = spacesSearchTerm
        }

        insertWikiLinkOnSpaceAdd(
            event,
            editor,
            spaceSelectorTriggerUsed,
            spaceName,
        )
    }

    function insertWikiLinkNode(
        type: 'wikilink' | 'hashtag',
        spaceName: string,
    ) {
        return editor.commands.insertWikiLinkNode({
            id: spaceName,
            content: spaceName,
            delimiter: type,
        })
    }

    function insertWikiLinkOnSpaceAdd(
        event,
        editor,
        spaceSelectorTriggerUsed,
        spaceName,
    ) {
        const currentPosition = editor.state.selection.anchor
        const queryLength = spacesSearchTerm?.length ?? 0

        if (spaceSelectorTriggerUsed === '[') {
            editor.commands.deleteRange({
                from: currentPosition - (queryLength + 1),
                to: currentPosition,
            })
            insertWikiLinkNode('wikilink', spaceName)
        } else if (
            spaceName.includes(' ') &&
            spaceSelectorTriggerUsed === '#'
        ) {
            editor.commands.deleteRange({
                from: currentPosition - queryLength,
                to: currentPosition,
            })
            insertWikiLinkNode('wikilink', spaceName)
        } else if (spaceSelectorTriggerUsed === '#') {
            editor.commands.deleteRange({
                from: currentPosition - (queryLength + 1),
                to: currentPosition,
            })
            insertWikiLinkNode('hashtag', spaceName)
        }
        editor.commands.insertContent(` `)

        resetSpaceSelector()
    }

    useEffect(() => {
        memexEditorRef.current = {
            addVideoSnapshotToEditor: async (imageData) => {
                const link = getAnnotationVideoLink(
                    getVideoLinkInfo({
                        youtubePlayer: props.getYoutubePlayer(),
                    }),
                )

                const remoteid = await getUniqueRemoteImageId()

                editor
                    .chain()
                    .insertContent(
                        marked
                            .parse(link + ' ', { breaks: true })
                            .replace(/<p>|<\/p>/g, '')
                            .trim(),
                    )
                    .run()

                // Get the current position of the cursor
                editor
                    .chain()
                    .setImage({
                        src: imageData,
                        remoteid: remoteid,
                    } as any)
                    .run()

                // Calculate the new position of the cursor
                const newPosition = editor.state.selection.anchor

                // editor.view.dispatch(
                editor
                    .chain()
                    .setTextSelection(newPosition + 2)
                    .focus()
                    .run()
            },
            addImageToEditor: async (imageData) => {
                const remoteid = await getUniqueRemoteImageId()

                // Get the current position of the cursor
                await editor
                    .chain()
                    .setImage({
                        src: imageData,
                        remoteid: remoteid,
                    } as any)
                    .run()

                // Calculate the new position of the cursor
                const newPosition = editor.state.selection.anchor

                // editor.view.dispatch(
                editor
                    .chain()
                    .setTextSelection(newPosition + 2)
                    .focus()
                    .run()
            },
            resetState: () => {
                setTimeout(() => {
                    clearEditorContent(editor)
                }, 10)
            },
            checkIfHasContent: async () => {
                let hasContent

                while (!finishedLoading.current) {
                    await new Promise((resolve) => setTimeout(resolve, 50))
                }
                if (
                    editor?.state.doc.textContent.length > 0 ||
                    editor?.getHTML().includes('<img')
                ) {
                    hasContent = true
                } else {
                    hasContent = false
                }

                return hasContent
            },
            checkIfReady: async () => {
                let isReady = false

                if (editor) {
                    isReady = true
                }

                return isReady
            },
            updateContentExternally: (content: string) => {
                replaceEditorContent(
                    editor,
                    replaceImgSrcWithFunctionOutputBrowser(
                        content,
                        process.env.NODE_ENV,
                    ),
                )
            },
            setEditable: (editable) => {
                editor?.setOptions({
                    editable: editable,
                })
            },
            focus: () => {
                editor.commands.focus()
            },
            insertContentAt: (pos, content) => {
                let position = pos ?? editor.state.selection.anchor

                editor
                    .chain()
                    .insertContentAt(position, content)
                    .setTextSelection(position + content.length)
                    .run()
            },
            insertWikiLink: (pos, content) => {
                let position = pos ?? editor.state.selection.anchor

                editor
                    .chain()
                    .insertContentAt(position, content)
                    .setTextSelection(position + content.length - 1)
                    .run()
            },
            addYoutubeTimestamp: () => {
                const link = getAnnotationVideoLink(
                    getVideoLinkInfo({
                        youtubePlayer: props.getYoutubePlayer(),
                    }),
                )

                const finalLink = link.replace(/\\/g, '')
                editor
                    .chain()
                    .insertContentAt(
                        editor.state.selection.anchor,
                        marked
                            .parse(finalLink, { breaks: true })
                            .replace(/<p>|<\/p>/g, '')
                            .trim() + ' ',
                    )
                    .focus()
                    .run()
            },
            addYoutubeTimestampWithText: async (text, showLoadingSpinner) => {
                if (showLoadingSpinner) {
                    editor?.setOptions({
                        editable: false,
                    })
                    editor
                        ?.chain()
                        .focus()
                        .insertContentAt(editor.state.selection.anchor, [
                            {
                                type: 'text',
                                text: 'Loading Summary...',
                                marks: [{ type: 'loadingMark' }],
                            },
                        ])
                        .insertContentAt(
                            editor.state.selection.anchor,
                            marked
                                .parse(text ?? '', { breaks: true })
                                .replace(/<p>|<\/p>/g, '')
                                .trim() + ' ',
                        )
                        .run()
                    return true
                } else {
                    editor?.setOptions({
                        editable: true,
                    })
                    clearEditorContent(editor)
                    const renderer = new marked.Renderer()
                    renderer.paragraph = (text) => `<p>${text}</p>`

                    const parsedContent = marked(text, {
                        renderer: renderer,
                        breaks: true,
                    }) // Enable breaks to treat new lines as paragraphs
                    replaceEditorContent(editor, parsedContent)
                    handleUpdate({ editor })
                    return true
                }
            },
        }
        props.setEditorInstanceRef?.(memexEditorRef.current)
        setEditable(props.editable)
        editor?.setOptions({
            editable: props.editable,
        })

        showSpacesSelectorRef.current = showSpacesSelector
    }, [
        editor,
        props.editable,
        props.autoFocus,
        props.markdownContent,
        showSpacesSelector,
        confirmViaSpaceKeyRef,
    ])

    // const handleMarkdownInsertsConversion = async (editor: Editor) => {
    //     const currentEditorContent = editor.getHTML()
    //     const currentEditorContentText = editor.state.doc.textContent
    //     const regexForMarkDownLinks = /\[([^\]]+)\]\((https?:\/\/[^\s]+)\)/
    //     const match = currentEditorContent.match(regexForMarkDownLinks)

    //     if (match) {
    //         const [fullMatch, text, href] = match
    //         const textPosition = currentEditorContentText.match(
    //             regexForMarkDownLinks,
    //         )?.index

    //         let restOfStringAfterMatch = ''
    //         if (textPosition !== undefined) {
    //             restOfStringAfterMatch = currentEditorContentText.substring(
    //                 textPosition + fullMatch.length,
    //                 currentEditorContentText.length,
    //             )

    //             if (restOfStringAfterMatch.length === 0) {
    //                 restOfStringAfterMatch = ' '
    //             }
    //         }
    //         let contentToInsert = currentEditorContent
    //         contentToInsert = contentToInsert.replace(
    //             fullMatch,
    //             `<a href="${href}">${text}</a>`,
    //         )

    //         editor.commands.setContent(contentToInsert)

    //         await new Promise((resolve) => setTimeout(resolve, 100))

    //         // Assuming `editor` is your editor instance and you already have the `restOfStringAfterMatch` variable
    //         // First, find the position at the end of the current block
    //         const { state } = editor
    //         const { selection } = state
    //         const blockEndPos = selection.$head.end()

    //         // Now, insert your content at the end of the current block
    //         editor.view.dispatch(
    //             state.tr.insert(
    //                 blockEndPos,
    //                 state.schema.text(restOfStringAfterMatch),
    //             ),
    //         )

    //         // Ensure the editor is focused
    //         editor.view.focus()

    //         await new Promise((resolve) => setTimeout(resolve, 100))
    //         return true
    //     }
    // }

    // function removeLoadingNode(editor) {
    //     const { doc } = editor.state
    //     let transaction = editor.state.tr
    //     let removed = false

    //     doc.descendants((node, pos) => {
    //         if (node.marks.some((mark) => mark.type.name === 'loadingMark')) {
    //             transaction = transaction.delete(pos, pos + node.nodeSize)
    //             removed = true
    //         }
    //     })

    //     if (removed) {
    //         editor.view.dispatch(transaction)
    //     }
    // }

    const renderImageModal = (editor) => {
        if (!showImageModal) {
            return null
        }

        return (
            <PopoutBox
                targetElementRef={imageModalButtonRef.current}
                placement={'bottom-end'}
                closeComponent={() => {
                    setShowImageModal(false)
                }}
                offsetX={5}
                getPortalRoot={props.getRootElement}
            >
                <ImageAddContainer>
                    <TextField
                        placeholder={'Add Image URL'}
                        value={imageURL}
                        onChange={(e) => {
                            setImageUrl((e.target as HTMLInputElement).value)
                        }}
                        onClick={(event) => {
                            event.stopPropagation()
                        }}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                editor
                                    .chain()
                                    .focus()
                                    .setImage({
                                        src: imageURL,
                                    })
                                    .insertContent([
                                        {
                                            type: 'paragraph',
                                        },
                                    ])
                                    .run()

                                setShowImageModal(false)
                                setImageUrl('')
                            }
                        }}
                    />
                    <Icon
                        icon="plus"
                        onClick={(e) => {
                            editor
                                .chain()
                                .focus()
                                .setImage({
                                    src: imageURL,
                                })
                                .insertContent([
                                    {
                                        type: 'paragraph',
                                    },
                                ])
                                .run()

                            setShowImageModal(false)
                            setImageUrl('')
                        }}
                        heightAndWidth={'26px'}
                        color={'prime1'}
                    />
                </ImageAddContainer>
                <TipBox>
                    You can also paste or drop any image into the editor
                </TipBox>
            </PopoutBox>
        )
    }

    const renderQuickTutorial = () => {
        if (!showQuickTutorial) {
            return null
        }
        return (
            <PopoutBox
                targetElementRef={quickTutorialButtonRef.current}
                placement={'bottom-end'}
                closeComponent={() => {
                    setShowQuickTutorial(false)
                }}
                strategy={'fixed'}
                offsetX={5}
                getPortalRoot={props.getRootElement}
            >
                <QuickTutorial
                    hideShortCutSection
                    getRootElement={props.getRootElement}
                />
            </PopoutBox>
        )
    }

    const renderSpacePicker = () => {
        if (!showSpacesSelector[0]) {
            return null
        }

        return (
            <PopoutBox
                targetElementRef={quickTutorialButtonRef.current}
                placement={'bottom-end'}
                closeComponent={() => {
                    setShowSpacesSelector([null, null])
                }}
                strategy={'fixed'}
                // offsetX={showSpacesSelector[0]}
                // offsetY={showSpacesSelector[1]}
                getPortalRoot={props.getRootElement}
            >
                <SpaceSuggestionsContainer>
                    <SpaceSuggestionsScrollContainer>
                        {props.spaceSearchSuggestions?.length === 0 &&
                        spacesSearchTerm?.length > 0 ? (
                            <AddNewSpaceBox
                                onClick={() => {
                                    props.addNewSpaceViaWikiLinks(
                                        spacesSearchTerm,
                                    )
                                }}
                            >
                                <AddNewSpaceBoxText>
                                    <Icon
                                        icon="plus"
                                        heightAndWidth={'16px'}
                                        color={'prime1'}
                                    />
                                    {spacesSearchTerm}
                                </AddNewSpaceBoxText>
                                <DoubleSpaceConfirm>
                                    Press{' '}
                                    {confirmViaSpaceKeyRef.current &&
                                        `"Space" or `}{' '}
                                    "Enter" to confirm
                                </DoubleSpaceConfirm>
                            </AddNewSpaceBox>
                        ) : (
                            props.spaceSearchSuggestions?.map(
                                (space, index) => {
                                    return (
                                        <SpaceSuggestionEntry
                                            isSelected={
                                                index === selectedSpaceIndex
                                            }
                                            onClick={(e) => {
                                                e.preventDefault()
                                                selectSpace(e)
                                                // props.selectSpace(
                                                //     props
                                                //         .spaceSearchSuggestions[
                                                //         index
                                                //     ]?.id,
                                                // )
                                            }}
                                            onMouseEnter={() => {
                                                setSelectedSpaceIndex(index)
                                            }}
                                        >
                                            {space.name}
                                        </SpaceSuggestionEntry>
                                    )
                                },
                            )
                        )}
                    </SpaceSuggestionsScrollContainer>
                </SpaceSuggestionsContainer>
            </PopoutBox>
        )
    }

    return (
        <>
            <EditorContainer
                readOnly={props.readOnly}
                onClick={(event: any) => {
                    if ((event.target as HTMLElement).nodeName === 'A') {
                        event.preventDefault()
                        interceptLinks(
                            event,
                            props.contextLocation ?? 'in-page',
                            props.getYoutubePlayer,
                        )
                        event.stopPropagation()
                    }
                }}
                onMouseDown={(event) => {
                    if (!props.readOnly) {
                        handleMouseDown(event)
                    }
                }}
                isEditable={editable}
                ref={editorContainerRef}
                truncateEditor={truncateEditor && !editable}
                height={props.height ?? 'auto'}
                promptPlaceholder={props.promptPlaceholder}
                isEmpty={props.markdownContent?.length === 0}
                defaultMinimized={props.defaultMinimized}
            >
                <EditorContent
                    lang="en"
                    className="ProseMirrorContainer"
                    editor={editor}
                />
                {editable &&
                    !(
                        props.defaultMinimized &&
                        props.markdownContent?.length === 0
                    ) && (
                        <ButtonRow>
                            <LeftButtonRow>
                                {!props.slimEditorActions && (
                                    <TooltipBox
                                        placement={'bottom'}
                                        tooltipText={
                                            detectVideoPlayeronPage() ||
                                            props.getYoutubePlayer?.()
                                                ? 'Add video timestamp'
                                                : 'Video time stamp not available'
                                        }
                                        getPortalRoot={props.getRootElement}
                                    >
                                        <Icon
                                            filePath="timestampIcon"
                                            padding={'4px'}
                                            heightAndWidth={'16px'}
                                            disabled={
                                                detectVideoPlayeronPage() ||
                                                props.getYoutubePlayer?.()
                                                    ? false
                                                    : true
                                            }
                                            onClick={() => {
                                                const link =
                                                    getAnnotationVideoLink(
                                                        getVideoLinkInfo({
                                                            youtubePlayer:
                                                                props.getYoutubePlayer(),
                                                        }),
                                                    )
                                                editor
                                                    .chain()
                                                    .insertContent(
                                                        marked.parseInline(
                                                            link + ' ',
                                                        ),
                                                    )
                                                    .focus()
                                                    .run()
                                            }}
                                        />
                                    </TooltipBox>
                                )}

                                <TooltipBox
                                    placement={'bottom'}
                                    tooltipText={<>Highlight</>}
                                    getPortalRoot={props.getRootElement}
                                >
                                    <Icon
                                        filePath="highlight"
                                        padding={'4px'}
                                        heightAndWidth={'16px'}
                                        onClick={() =>
                                            editor
                                                .chain()
                                                .focus()
                                                .toggleHighlight()
                                                .run()
                                        }
                                    />
                                </TooltipBox>
                                <TooltipBox
                                    placement={'bottom'}
                                    tooltipText={<>Bold</>}
                                    getPortalRoot={props.getRootElement}
                                >
                                    <Icon
                                        filePath="boldIcon"
                                        padding={'4px'}
                                        heightAndWidth={'16px'}
                                        onClick={() =>
                                            editor
                                                .chain()
                                                .focus()
                                                .toggleBold()
                                                .run()
                                        }
                                    />
                                </TooltipBox>
                                <TooltipBox
                                    placement={'bottom'}
                                    tooltipText={'Italic'}
                                    getPortalRoot={props.getRootElement}
                                >
                                    <Icon
                                        filePath="italicIcon"
                                        padding={'4px'}
                                        heightAndWidth={'16px'}
                                        onClick={() =>
                                            editor
                                                .chain()
                                                .focus()
                                                .toggleItalic()
                                                .run()
                                        }
                                    />
                                </TooltipBox>
                                <TooltipBox
                                    placement={'bottom'}
                                    tooltipText={<>Heading 1</>}
                                    getPortalRoot={props.getRootElement}
                                >
                                    <Icon
                                        filePath="h1Icon"
                                        padding={'4px'}
                                        heightAndWidth={'16px'}
                                        onClick={() =>
                                            editor
                                                .chain()
                                                .focus()
                                                .toggleHeading({ level: 1 })
                                                .run()
                                        }
                                    />
                                </TooltipBox>
                                <TooltipBox
                                    placement={'bottom'}
                                    tooltipText={<>Heading 2</>}
                                    getPortalRoot={props.getRootElement}
                                >
                                    <Icon
                                        filePath="h2Icon"
                                        padding={'4px'}
                                        heightAndWidth={'16px'}
                                        onClick={() =>
                                            editor
                                                .chain()
                                                .focus()
                                                .toggleHeading({ level: 2 })
                                                .run()
                                        }
                                    />
                                </TooltipBox>
                                <TooltipBox
                                    placement={'bottom'}
                                    tooltipText={'Bullet List'}
                                    getPortalRoot={props.getRootElement}
                                >
                                    <Icon
                                        filePath="bulletListIcon"
                                        padding={'4px'}
                                        heightAndWidth={'16px'}
                                        onClick={() =>
                                            editor
                                                .chain()
                                                .focus()
                                                .toggleBulletList()
                                                .run()
                                        }
                                    />
                                </TooltipBox>
                                <TooltipBox
                                    placement={'bottom'}
                                    tooltipText={'Numberd List'}
                                    getPortalRoot={props.getRootElement}
                                >
                                    <Icon
                                        filePath="numberedListIcon"
                                        padding={'4px'}
                                        heightAndWidth={'16px'}
                                        onClick={() =>
                                            editor
                                                .chain()
                                                .focus()
                                                .toggleOrderedList()
                                                .run()
                                        }
                                    />
                                </TooltipBox>
                                {!props.slimEditorActions && (
                                    <>
                                        <TooltipBox
                                            placement={'bottom'}
                                            tooltipText={'Strike Through'}
                                            getPortalRoot={props.getRootElement}
                                        >
                                            <Icon
                                                filePath="strikethroughIcon"
                                                padding={'4px'}
                                                heightAndWidth={'16px'}
                                                onClick={() =>
                                                    editor
                                                        .chain()
                                                        .focus()
                                                        .toggleStrike()
                                                        .run()
                                                }
                                            />
                                        </TooltipBox>
                                        <TooltipBox
                                            placement={'bottom'}
                                            tooltipText={'Add image from url'}
                                            getPortalRoot={props.getRootElement}
                                        >
                                            <Icon
                                                filePath="imageIcon"
                                                padding={'4px'}
                                                heightAndWidth={'16px'}
                                                onClick={() =>
                                                    setShowImageModal(true)
                                                }
                                                containerRef={
                                                    imageModalButtonRef
                                                }
                                                active={showImageModal}
                                            />
                                        </TooltipBox>
                                    </>
                                )}
                            </LeftButtonRow>
                            <RightButtonRow>
                                <TooltipBox
                                    placement={'bottom-end'}
                                    tooltipText={'Formatting Help'}
                                    getPortalRoot={props.getRootElement}
                                >
                                    <Icon
                                        filePath="helpIcon"
                                        padding={'4px'}
                                        heightAndWidth={'16px'}
                                        onClick={() =>
                                            setShowQuickTutorial(true)
                                        }
                                        containerRef={quickTutorialButtonRef}
                                        active={showQuickTutorial}
                                    />
                                </TooltipBox>
                            </RightButtonRow>
                        </ButtonRow>
                    )}
                {truncateEditor != null && !editable && (
                    <TruncateEditorBar
                        onClick={() => {
                            setTruncateEditor(!truncateEditor)
                        }}
                    >
                        <Icon
                            filePath={truncateEditor ? 'expand' : 'compress'}
                            heightAndWidth={'18px'}
                            hoverOff
                        />
                        {truncateEditor ? 'Show More' : 'Show Less'}
                    </TruncateEditorBar>
                )}
                {renderImageModal(editor)}
                {renderQuickTutorial()}
                {renderSpacePicker()}
            </EditorContainer>
        </>
    )
}

const AddNewSpaceBoxText = styled.div`
    display: flex;
    align-items: center;
    grid-gap: 10px;

    white-space: nowrap;
`

const DoubleSpaceConfirm = styled.div`
    color: ${(props) => props.theme.colors.greyScale5};
    font-size: 12px;
    width: 100%;
    height: -webkit-fill-available;
    margin-top: 1px;
    width: 100%;
`

const AddNewSpaceBox = styled.div`
    display: flex;
    align-items: center;
    justify-content: flex-start;
    width: fill-available;
    width: -moz-available;
    grid-gap: 20px;
    padding: 0 10px;
    color: ${(props) => props.theme.colors.greyScale7};
    flex-direction: row;
    border-radius: 6px;
    &:hover {
        background-color: ${(props) => props.theme.colors.greyScale2};
    }
    grid-gap: 10px;
`

const SpaceSuggestionsScrollContainer = styled.div`
    height: fit-content;
`

const SpaceSuggestionsContainer = styled.div`
    display: flex;
    flex-direction: column;
    grid-gap: 5px;
    justify-content: space-between;
    max-height: 400px;
    overflow: scroll;
    padding: 10px;
    width: 350px;
    ::-webkit-scrollbar {
        background: transparent;
        width: 8px;
    }

    /* Track */
    ::-webkit-scrollbar-track {
        background: transparent;
        margin: 2px 0px 2px 0px;
        width: 8px;
        padding: 1px;
    }

    /* Handle */
    ::-webkit-scrollbar-thumb {
        background: ${(props) => props.theme.colors.greyScale2};
        border-radius: 10px;
        width: 4px;
    }

    /* Handle on hover */
    ::-webkit-scrollbar-thumb:hover {
        background: ${(props) => props.theme.colors.greyScale3};
        cursor: pointer;
    }
`
const SpaceSuggestionEntry = styled.div<{
    isSelected: boolean
}>`
    display: flex;
    justify-content: space-between;
    border-radius: 5px;
    color: ${(props) => props.theme.colors.greyScale7};
    height: 34px;
    font-size: 14px;
    align-items: center;
    padding: 0 10px;
    &:hover {
        background-color: ${(props) => props.theme.colors.greyScale2};
    }

    ${(props) =>
        props.isSelected &&
        css`
            background-color: ${(props) => props.theme.colors.greyScale2};
        `}
`

const TruncateEditorBar = styled.div`
    width: 100%;
    display: flex;
    justify-content: center;
    align-items: center;
    height: 30px;
    background-color: ${(props) => props.theme.colors.black};
    position: sticky;
    bottom: 0;
    cursor: pointer;
    box-sizing: border-box;

    &:hover {
        cursor: pointer;
    }
`

const spinner = keyframes`
    0% { transform: rotate(0deg); }
    100% { transform: rotate(360deg); }
`

const LoadingSpinner = styled.span`
    display: inline-block;
    width: 16px;
    height: 16px;
    border: 2px solid rgba(0, 0, 0, 0.1);
    border-radius: 50%;
    border-top-color: black;
    animation: ${spinner} 1s linear infinite;
`

const ImageAddContainer = styled.div`
    display: flex;
    align-items: center;
    justify-content: space-between;
    grid-gap: 5px;
    padding: 5px;
`

const TipBox = styled.div`
    color: ${(props) => props.theme.colors.greyScale5};
    font-size: 12px;
    padding: 0 10px 5px 10px;
    font-family: 'Satoshi', sans-serif;
    font-feature-settings:
        'pnum' on,
        'lnum' on,
        'case' on,
        'ss03' on,
        'ss04' on,
        'liga' off;
`
const slideInFromBottom = keyframes`
  0% {
    transform: translateY(50%);
    opacity: 0;
  }
  100% {
    transform: translateY(0);
    opacity: 1;
  }
`
const ButtonRow = styled.div<{
    hasAlreadyRendered?: boolean
}>`
    display: flex;
    width: fill-available;
    height: fit-content;
    grid-gap: 10px;
    padding: 5px 10px;
    justify-content: space-between;
    // border-top: 1px solid ${(props) => props.theme.colors.greyScale3};
    overflow: scroll;

    &::-webkit-scrollbar {
        display: none;
    }

    scrollbar-width: none;

    ::-webkit-scrollbar {
        background: transparent;
        width: 8px;
    }

    /* Track */
    ::-webkit-scrollbar-track {
        background: transparent;
        margin: 2px 0px 2px 0px;
        width: 8px;
        padding: 1px;
    }

    /* Handle */
    ::-webkit-scrollbar-thumb {
        background: ${(props) => props.theme.colors.greyScale2};
        border-radius: 10px;
        width: 4px;
    }

    /* Handle on hover */
    ::-webkit-scrollbar-thumb:hover {
        background: ${(props) => props.theme.colors.greyScale3};
        cursor: pointer;
    }

    @keyframes slideInFromBottom {
        0% {
            transform: translateY(50%);
            opacity: 0;
        }
        100% {
            transform: translateY(0);
            opacity: 1;
        }
    }

    ${(props) =>
        !props.hasAlreadyRendered &&
        css`
            animation: slideInFromBottom 100ms ease-in-out;
        `}
`

const RightButtonRow = styled.div`
    display: flex;
    justify-content: flex-end;
    grid-gap: 10px;
    align-items: center;
`

const LeftButtonRow = styled.div`
    display: flex;
    justify-content: flex-end;
    grid-gap: 5px;
    align-items: center;
`

const EditorContainer = styled.div<{
    isRibbonCommentBox?: boolean
    isEditable: boolean
    isEmpty?: boolean
    readOnly?: boolean
    truncateEditor?: boolean
    height?: string
    promptPlaceholder?: string
    defaultMinimized?: boolean
}>`
    position: relative;
    display: flex;
    flex-direction: column;
    flex: 1;


    ${(props) =>
        props.height &&
        css`
            height: ${props.height};
        `}
    ${(props) =>
        props.isEmpty &&
        css`
            min-height: 50px;
        `}
        ${(props) =>
            props.truncateEditor &&
            css`
                max-height: 400px;
                height: fit-content;
                overflow: hidden;
            `}
            
            
            
    ${(props) =>
        !props.isEditable &&
        !props.readOnly &&
        css`
            &:hover {
                background-color: ${(props) => props.theme.colors.greyScale3}20;
            }
        `}
    // General Editor Stylings
    min-height: fit-content;
    border-radius: 8px;
    width: 100%;
    transition: height 150ms ease-in-out;
    ${(props) =>
        props.isEditable &&
        css`
            background-color: ${(props) => props.theme.colors.greyScale3}30;
        `}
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

    .ProseMirror p.placeholder-empty:first-child::before {
        content: attr(data-placeholder);
        float: left;
        color: ${(props) => props.theme.colors.greyScale4};
        pointer-events: none;
        height: 0;
    }

    .ProseMirrorContainer {

        ${(props) =>
            props.height &&
            css`
                height: ${props.height};
            `}
        flex: 1;

        font-family: 'Satoshi', sans-serif;
font-feature-settings: 'pnum' on, 'lnum' on, 'case' on, 'ss03' on, 'ss04' on, 'liga' off;
        min-height: fit-content;
        resize: vertical;
        font-family: 'Satoshi', sans-serif;
font-feature-settings: 'pnum' on, 'lnum' on, 'case' on, 'ss03' on, 'ss04' on, 'liga' off;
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

    ${(props) =>
        props.isEmpty &&
        css`
            .ProseMirror {
                min-height: 50px;
            }
        `}

        ${(props) =>
            props.defaultMinimized &&
            props.isEmpty &&
            css`
                min-height: 24px;

                .ProseMirror {
                    min-height: 24px;
                }
            `}
    // Headers
    & h1 {
        font-size: 20px;
        margin-block-start: 1em;
        margin-block-end: 0.5em;
        line-height: 22px;
        font-weight: 600;

        &:first-child {
            margin-top: 5px;
        }
        & * {
            font-weight: 600;
            font-size: 18px;
        }
    }

    & h2 {
        margin-block-start: 1em;
        margin-block-end: 0.5em;
        line-height: 22px;
        font-size: 18px;
        font-weight: 600;

        &:first-child {
            margin-top: 5px;
        }
        & * {
            font-weight: 600;
            font-size: 17px;
        }
    }

    & h3 {
        font-size: 16px;
        margin-block-start: 1em;
        margin-block-end: 0.5em;
        line-height: 22px;
        font-weight: 600;

        &:first-child {
            margin-top: 5px;
            font-size: 16px;
        }
        & * {
            font-weight: 600;
            font-size: 16px;
        }
    }

    & h4 {
        margin-block-start: 1em;
        margin-block-end: 0.5em;
        font-weight: 600;

        &:first-child {
            margin-top: 5px;
        }
    }

    & h5 {
        margin-block-start: 1em;
        margin-block-end: 0.5em;

        &:first-child {
            margin-top: 5px;
        }
    }
    // Lists
    & li {
        line-height: 20px;
        margin-left: -15px;
    }

    & ul {
        margin-block-start: 0.5em;
        margin-block-end: 0.5em;
    }

    // Paragraphs

    & p {
        margin-block-start: 0.5em;
        margin-block-end: 0.5em;
        hyphens: none;
        font-size: 14px;
        font-weight: ${(props) =>
            props.theme.variant === 'light' ? 400 : 400};

        & img {
            height: auto;
            max-width: fill-available;
            width: auto;
            background: white;
            max-height: 250px;
        }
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

        :first-child {
            margin-block-start: 0em;
        }
        :last-child {
            margin-block-end: 0em;
        }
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
        white-space: nowrap;
        overflow: auto;

        & * {
            font-family: 'Courier New' !important;
        }


        // Custom scrollbar styles
        &::-webkit-scrollbar {
            width: 12px;
        }

        &::-webkit-scrollbar-track {
            background: ${(props) => props.theme.colors.greyScale2};
            border-radius: 10px;
        }

        &::-webkit-scrollbar-thumb {
            background-color: ${(props) => props.theme.colors.greyScale4};
            border-radius: 10px;
            border: 3px solid ${(props) => props.theme.colors.greyScale2};
        }

        &::-webkit-scrollbar-thumb:hover {
            background-color: ${(props) => props.theme.colors.greyScale5};
        }

        &::-webkit-scrollbar-thumb:active {
            background-color: ${(props) => props.theme.colors.greyScale6};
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
        overflow: auto;

        & code {
            width: 100%;
            padding: unset;
            border: none;
            border-radius: unset;
            background-color: unset;
            color: inherit;
            white-space: pre-wrap;  

    width: max-content;
    display: flex;
        }
        & * {
            font-family: 'Courier New' !important;
        }


        // Custom scrollbar styles
        &::-webkit-scrollbar {
            width: 12px;
        }

        &::-webkit-scrollbar-track {
            background: ${(props) => props.theme.colors.greyScale2};
            border-radius: 10px;
        }

        &::-webkit-scrollbar-thumb {
            background-color: ${(props) => props.theme.colors.greyScale4};
            border-radius: 10px;
            border: 3px solid ${(props) => props.theme.colors.greyScale2};
        }

        &::-webkit-scrollbar-thumb:hover {
            background-color: ${(props) => props.theme.colors.greyScale5};
        }

        &::-webkit-scrollbar-thumb:active {
            background-color: ${(props) => props.theme.colors.greyScale6};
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

  .katex-html{
    display: none;
  }


    }
`

export default MemexEditor
