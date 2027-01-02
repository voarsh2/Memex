import type { JSX } from 'react'
import React from 'react'
import styled from 'styled-components'
import KeyboardShortcuts from '../../common-ui/components/keyboard-shortcuts'

export interface ShortcutElData {
    id: string
    name: string
    text: React.ReactNode
    subText?: JSX.Element
    tooltip?: string
    toggleOn?: string
    toggleOff?: string
}

const Optionallist = styled.div`
    color: ${(props) => props.theme.colors.greyScale5};
    display: flex;
    grid-gap: 5px;
    align-items: center;
`

const shareText: JSX.Element = (
    <Optionallist>
        optional:{' '}
        <KeyboardShortcuts
            optionalTooltipText={
                <span>
                    Optional:
                    <br /> Note auto-added to every Space the page is in
                </span>
            }
            optional={'shift'}
            getRootElement={null}
        />
    </Optionallist>
)

export const shortcuts: ShortcutElData[] = [
    {
        id: 'open-AI-summaries',
        name: 'askAI',
        text: 'Summarise this page or selected text',
        tooltip: 'Add tags to page',
    },
    {
        id: 'highlight-shortcut',
        name: 'createHighlight',
        text: 'Highlight selected text',
        subText: shareText,
    },
    {
        id: 'annotation-shortcut',
        name: 'createAnnotation',
        text: 'Annotate selected text',
        subText: shareText,
    },
    // {
    //     id: 'add-comment-shortcut',
    //     name: 'addComment',
    //     text: 'Add note to current page',
    //     tooltip: 'Add note to page',
    // },
    {
        id: 'open-dashboard-shortcut',
        name: 'openDashboard',
        text: 'Open Dashboard',
        tooltip: 'Search Memex',
    },
    {
        id: 'copy-highlight-link',
        name: 'copyCurrentLink',
        text: 'Share link to page or highlighted text',
        tooltip: 'Share link to page or highlighted text',
    },
    // {
    //     id: 'show-highlights-shortcut',
    //     name: 'toggleHighlights',
    //     text: 'Toggle visibility of highlights (with no text selected)',
    //     tooltip: 'Toggle Highlights',
    // },
    {
        id: 'sidebar-shortcut',
        name: 'toggleSidebar',
        text: 'Open Sidebar',
        toggleOn: 'View Annotations',
        toggleOff: 'Open',
    },
    {
        id: 'add-to-coll-shortcut',
        name: 'addToCollection',
        text: 'Add current page (or text, if highlighted) to Space',
        tooltip: 'Add to Spaces',
        subText: shareText,
    },
    {
        id: 'share-page-shortcut',
        name: 'sharePage',
        text: 'Share link to annotations on this page',
        tooltip: 'Share link to annotations on this page',
    },
    {
        id: 'create-bm-shortcut',
        name: 'createBookmark',
        text: 'Save & Full-Text Index Page',
        toggleOn: 'Save & Full-Text Index Page',
        toggleOff: 'Save & Full-Text Index Page',
    },
    // Hidden: tags have become Spaces, and no key is ever bound to this one (it
    // is missing from the extension's shortcut defaults and loader).
    // {
    //     id: 'add-tag-shortcut',
    //     name: 'addTag',
    //     text: 'Add tags to current page (opens picker)',
    //     tooltip: 'Add tags to page',
    // },
    {
        id: 'ask-ai',
        name: 'askAI',
        text: 'Summarise page',
        tooltip: 'Summarise Page',
    },
]
