import React from 'react'
import styled from 'styled-components'

import ItemBoxBottom, {
    ItemBoxBottomAction,
} from '../../../common-ui/components/item-box-bottom'
import MemexEditor, { MemexEditorInstance } from '../../../editor'
import { YoutubePlayer } from '../../../services/youtube/types'
import { ImageSupportInterface } from '../../../image-support/types'

export interface Props {
    comment: string
    isCreating: boolean
    variant?: 'new-item' | 'dark-mode'
    onChange: (comment: string) => void
    onConfirm: () => void
    onCancel: () => void
    getYoutubePlayer?(): YoutubePlayer
    setAnnotationCreating?(isCreating: boolean): void
    setEditorInstanceRef?: (instance: MemexEditorInstance) => void
    imageSupport: ImageSupportInterface
    getRootElement: () => HTMLElement
}

export default class AnnotationCreate extends React.PureComponent<Props> {
    private handleInputKeyDown: React.KeyboardEventHandler = (e) => {
        e.stopPropagation()
        const metaKeyPressed =
            navigator.platform === 'MacIntel' ? e.metaKey : e.ctrlKey

        if (e.key === 'Enter' && metaKeyPressed) {
            return this.props.onConfirm()
        }
        if (e.key === 'Escape') {
            return this.props.onCancel()
        }
    }

    private editor: MemexEditorInstance | null = null

    private calcFooterActions(): ItemBoxBottomAction[] {
        if (!this.props.isCreating) {
            return []
        }
        return [
            {
                key: 'cancel-create-btn',
                onClick: this.props.onCancel,
                tooltipText: 'Cancel changes',
                imageColor: 'prime1',
                image: 'removeX',
            },
            {
                key: 'save-create-btn',
                onClick: this.props.onConfirm,
                tooltipText: 'Save changes',
                ButtonText: 'Save',
                imageColor: 'prime1',
                image: 'check',
            },
        ]
    }

    render() {
        return (
            <MainContainer>
                {!this.props.isCreating ? (
                    <EditorDummy
                        onClick={() => this.props.setAnnotationCreating(true)}
                    >
                        Write a note...
                    </EditorDummy>
                ) : (
                    <>
                        <EditorContainer>
                            <MemexEditor
                                setDebouncingSaveBlock={() => null}
                                markdownContent={this.props.comment}
                                onContentUpdate={(content, position) => {
                                    this.props.onChange(content)
                                }}
                                onKeyDown={this.handleInputKeyDown}
                                promptPlaceholder="Write a note..."
                                // youtubeShortcut={this.state.youtubeShortcut}
                                getYoutubePlayer={this.props.getYoutubePlayer}
                                autoFocus={this.props.isCreating}
                                setEditorInstanceRef={(ref) =>
                                    this.props.setEditorInstanceRef(ref)
                                }
                                imageSupport={this.props.imageSupport}
                                getRootElement={this.props.getRootElement}
                                openImageInPreview={() => null}
                            />
                        </EditorContainer>
                        {this.props.comment && (
                            <ItemBoxBottom
                                getRootElement={this.props.getRootElement}
                                actions={this.calcFooterActions()}
                                variant={this.props.variant}
                                creationInfo={{}}
                            />
                        )}
                    </>
                )}
            </MainContainer>
        )
    }
}

const MainContainer = styled.div`
    display: flex;
    width: fill-available;
    flex-direction: column;
    z-index: 10;
`

const EditorContainer = styled.div`
    display: flex;
    width: 100%;
    z-index: 10;
    background-color: ${(props) => props.theme.colors.greyScale2};
`

const EditorDummy = styled.div`
    outline: none;
    padding: 10px 10px;
    width: fill-available;
    border-radius: 6px;
    min-height: 20px;
    white-space: pre-wrap;
    overflow: hidden;
    background-color: ${(props) => props.theme.colors.greyScale2};
    font-family: 'Satoshi', sans-serif;
    font-feature-settings: 'pnum' on, 'lnum' on, 'case' on, 'ss03' on, 'ss04' on,
        'liga' off;
    cursor: text;
    float: left;
    color: ${(props) => props.theme.colors.greyScale5};
    display: flex;
    align-items: center;
    font-weight: 400;
`
