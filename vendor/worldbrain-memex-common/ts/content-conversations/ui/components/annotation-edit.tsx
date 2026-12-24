import * as React from 'react'
import styled from 'styled-components'

import { getKeyName } from '../../../utils/os-specific-key-names'
import MemexEditor, { MemexEditorInstance } from '../../../editor'
import type { YoutubePlayer } from '../../../services/youtube/types'
import { ImageSupportInterface } from '../../../image-support/types'

interface State {
    youtubeShortcut: string | null
    editorHeight: string
    isDeboucingEditor: boolean
    shouldShowEditor: boolean
}

export interface AnnotationEditEventProps {
    onEditConfirm: (
        showExternalConfirmations?: boolean,
    ) => (
        shouldShare: boolean,
        isProtected: boolean,
        opts?: {
            mainBtnPressed?: boolean
            keepListsIfUnsharing?: boolean
        },
    ) => void
    onEditCancel: () => void
    onCommentChange: (comment: string) => void
    imageSupport: ImageSupportInterface
    setEditing?: React.MouseEventHandler
}

export interface AnnotationEditGeneralProps {
    comment: string
    isShared?: boolean
    isBulkShareProtected?: boolean
    getYoutubePlayer?(): YoutubePlayer
    getYoutubeShortcut?(): Promise<string>
    contextLocation?: 'in-page' | 'webUI' | 'dashboard'
    getRootElement: () => HTMLElement
    selector?: string
    slimEditorActions?: boolean
    isEditMode?: boolean
    editorHeight?: string
    readOnly?: boolean
    openImageInPreview?: (imageSource: string) => Promise<void>
}

export interface Props
    extends AnnotationEditEventProps,
        AnnotationEditGeneralProps {
    rows?: number
}

class AnnotationEdit extends React.Component<Props> {
    static MOD_KEY = getKeyName({ key: 'mod' })

    private editorRef: MemexEditorInstance
    state: State = {
        youtubeShortcut: null,
        isDeboucingEditor: false,
        editorHeight: '50px',
        shouldShowEditor: true,
    }

    async componentDidMount() {
        // if (this.props.getYoutubeShortcut) {
        //     const youtubeShortcut = await this.props.getYoutubeShortcut()
        //     this.setState({ youtubeShortcut })
        // }
        this.editorRef?.setEditable(this.props?.isEditMode ?? false)

        const hasContent = await this.editorRef?.checkIfHasContent()
        if (!hasContent) {
            if (this.props.isEditMode) {
                this.setState({ shouldShowEditor: true })
            } else {
                this.setState({ shouldShowEditor: false })
            }
        } else {
            this.setState({ shouldShowEditor: true })
        }
    }

    async componentDidUpdate(prevProps: Props) {
        if (prevProps.isEditMode !== this.props.isEditMode) {
            this.editorRef?.setEditable(this.props?.isEditMode ?? false)

            const hasContent = await this.editorRef?.checkIfHasContent()
            if (!hasContent) {
                if (this.props.isEditMode) {
                    this.setState({ shouldShowEditor: true })
                } else {
                    this.setState({ shouldShowEditor: false })
                }
            } else {
                this.setState({ shouldShowEditor: true })
            }
        }
    }

    focusEditor() {
        this.editorRef?.focus()
    }

    setDebouncingSaveBlock = (isDeboucingEditor: boolean) => {
        this.setState({ isDeboucingEditor })
    }

    private saveEdit(shouldShare, isProtected) {
        if (!this.state.isDeboucingEditor) {
            this.props.onEditConfirm(true)(shouldShare, isProtected)
        }
        //AnnotationEditable.removeMarkdownHelp()
    }

    private handleInputKeyDown: React.KeyboardEventHandler = (e) => {
        if (navigator.platform === 'MacIntel') {
            if (e.key === 'Enter' && e.shiftKey && e.metaKey) {
                e.stopPropagation()
                e.preventDefault()
                return this.saveEdit(true, false)
            }

            if (e.key === 'Enter' && e.shiftKey && e.altKey) {
                e.stopPropagation()
                e.preventDefault()
                return this.saveEdit(true, true)
            }

            if (e.key === 'Enter' && e.altKey) {
                e.stopPropagation()
                e.preventDefault()
                return this.saveEdit(false, false)
            }

            if (e.key === 'Enter' && e.metaKey) {
                e.stopPropagation()
                e.preventDefault()
                return this.props.onEditConfirm(false)(
                    this.props.isShared,
                    this.props.isBulkShareProtected,
                    { mainBtnPressed: true },
                )
            }
        } else {
            if (e.key === 'Enter' && e.shiftKey && e.ctrlKey) {
                return this.saveEdit(true, false)
            }

            if (e.key === 'Enter' && e.shiftKey && e.altKey) {
                return this.saveEdit(true, true)
            }

            // if (e.key === 'Enter' && e.altKey) {
            //     return this.saveEdit(false, true)
            // }

            if (e.key === 'Enter' && e.ctrlKey) {
                return this.saveEdit(false, false)
            }
        }

        if (e.key === 'Escape') {
            this.props.onEditCancel()
            return
        }
    }

    render() {
        if (
            this.state.shouldShowEditor ||
            this.props.comment ||
            this.props.isEditMode
        ) {
            return (
                <EditorContainer>
                    <MemexEditor
                        getYoutubePlayer={this.props.getYoutubePlayer}
                        onContentUpdate={(content) => {
                            this.props.onCommentChange(content)
                        }}
                        markdownContent={this.props.comment}
                        onKeyDown={this.handleInputKeyDown}
                        promptPlaceholder={`Add Note. Click on ( ? ) for formatting help.`}
                        setEditorInstanceRef={(ref) => (this.editorRef = ref)}
                        autoFocus
                        imageSupport={this.props.imageSupport}
                        getRootElement={this.props.getRootElement}
                        setDebouncingSaveBlock={this.setDebouncingSaveBlock}
                        slimEditorActions={
                            this.props.slimEditorActions ?? false
                        }
                        editable={this.props.isEditMode}
                        setEditing={this.props.setEditing}
                        readOnly={this.props.readOnly}
                        contextLocation={this.props.contextLocation}
                        openImageInPreview={this.props.openImageInPreview}
                    />
                </EditorContainer>
            )
        } else {
            return <></>
        }
    }
}

export default AnnotationEdit

const EditorContainer = styled.div`
    height: fit-content;
    padding: 0px 10px;
    width: fill-available;
    width: -moz-available;
    // transition: height 1s ease-in-out;
    // border-top: 1px solid ${(props) => props.theme.colors.greyScale3};

    &:first-child {
        border-top: none;
    }
`
