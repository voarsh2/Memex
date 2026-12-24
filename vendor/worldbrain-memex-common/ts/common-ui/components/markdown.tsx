import React from 'react'
import parse from 'html-react-parser'
import styled from 'styled-components'
import { YoutubePlayer } from '../../services/youtube/types'
import { interceptLinks } from '../utils/interceptVideoLinks'
// Option 2: Browser-only (lightweight)
// import { generateHTML } from '@tiptap/core'
import Document from '@tiptap/extension-document'
import Paragraph from '@tiptap/extension-paragraph'
import Text from '@tiptap/extension-text'
// Option 1: Browser + server-side
import CodeBlock from '@tiptap/extension-code-block'
import Heading from '@tiptap/extension-heading'
import Image from '@tiptap/extension-image'
import Link from '@tiptap/extension-link'
import ListItem from '@tiptap/extension-list-item'
import Placeholder from '@tiptap/extension-placeholder'
import Typography from '@tiptap/extension-typography'
import { generateHTML } from '@tiptap/html'
import StarterKit from '@tiptap/starter-kit'
import { marked } from 'marked'
import { ColorThemeKeys } from '../styles/types'
import replaceImgSrcWithFunctionOutputBrowser from '../../annotations/replaceImgSrcWithCloudAddressBrowser'

/// Autoscroll to video positions

export interface Props {
    children: string
    contextLocation?: string
    getYoutubePlayer?(): YoutubePlayer
    pageUrl?: string
    JSONcontent?: string
    isHighlight?: boolean
    isStream?: boolean
    textColor?: ColorThemeKeys
}

export default class Markdown extends React.Component<Props> {
    state = {
        parsedHtml: null,
        contentType: null,
    }

    async componentDidMount() {
        const isJSON = this.props.children?.startsWith('{"type":"doc"')
        const isMarkdown =
            !isJSON &&
            !this.props.children?.startsWith('<div>') &&
            !this.props.children?.startsWith('<p>')

        if (isJSON) {
            this.setState({ contentType: 'JSON' })
        }
        if (isMarkdown) {
            this.setState({ contentType: 'markdown' })
        }

        if (!isJSON && !this.props.isHighlight && !isMarkdown) {
            const newHTML = this.resolveRemoteImgSrcInHTML(this.props.children)
            this.setState({ parsedHtml: newHTML })
        }

        if (isMarkdown) {
            const childrenAsHTML = marked.parse(this.props.children)
            const newHTML = this.resolveRemoteImgSrcInHTML(childrenAsHTML)
            this.setState({ parsedHtml: newHTML })
        } else {
            const newHTML = this.resolveRemoteImgSrcInHTML(this.props.children)
            this.setState({ parsedHtml: newHTML })
        }
        if (this.props.isHighlight) {
            const newHTML = this.resolveRemoteImgSrcInHTML(this.props.children)
            this.setState({ parsedHtml: newHTML })
        }
    }

    intercept = (event) => {
        interceptLinks(
            event,
            this.props.contextLocation,
            this.props.getYoutubePlayer,
        )
    }

    private resolveRemoteImgSrcInHTML = (oldHTML: string) => {
        return replaceImgSrcWithFunctionOutputBrowser(
            oldHTML,
            process.env.NODE_ENV as 'development' | 'staging' | 'production',
        )
    }

    renderContent() {
        const { children, isHighlight } = this.props
        const { parsedHtml } = this.state

        if (children == null) {
            return null
        }

        if (this.state.contentType === 'JSON') {
            return parse(
                generateHTML(JSON.parse(children), [
                    Document,
                    Paragraph,
                    Text,
                    Typography,
                    Placeholder,
                    Link,
                    CodeBlock,
                    Heading,
                    Image,
                    StarterKit,
                    ListItem,
                ]),
            )
        } else if (this.props.isStream) {
            const childrenAsHTML = marked.parse(this.props.children)
            return parse(childrenAsHTML)
        } else if (isHighlight) {
            return parse(this.state.parsedHtml)
        } else if (this.state.contentType === 'markdown') {
            return parse(this.state.parsedHtml)
        } else if (parsedHtml) {
            return parse(this.state.parsedHtml)
        }

        return null // render nothing if none of the conditions match
    }

    render() {
        return (
            <Container
                onClick={this.intercept}
                textColor={this.props.textColor}
                lang="en"
            >
                {this.renderContent()}
            </Container>
        )
    }
}

const Container = styled.div<{ textColor }>`
    outline: none;
    width: 100%;
    hyphens: none;
    color: ${(props) =>
        props.textColor
            ? props.theme.colors[props.textColor]
            : props.theme.colors.white};
    line-height: 22px;
    word-break: break-word;
    font-size: 14px;
    font-weight: ${(props) => (props.theme.variant === 'light' ? 400 : 300)};
    letter-spacing: 0.8px;

    .WikiLink {
        text-decoration: none;
    }

    .a {
        text-decoration: none;
    }
    font-weight: ${(props) => (props.theme.variant === 'light' ? 400 : 300)};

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

    & img {
        max-width: fill-available;
        width: auto;
        height: auto;
        border: 1px solid ${(props) => props.theme.colors.greyScale3};
        border-radius: 6px;
        max-height: 400px;
    }

    & li {
        margin-top: 5px;
        line-height: 20px;
        margin-left: -15px;
    }

    & p {
        margin-block-start: 0.5em;
        margin-block-end: 0.5em;
        hyphens: none;
        font-size: 14px;
        font-weight: ${(props) =>
            props.theme.variant === 'light' ? 400 : 300};

        & img {
            height: auto;
            max-width: fill-available;
            width: auto;
            background: white;
            max-height: 250px;
        }
    }

    & ul {
        margin-top: 5px;
        margin-block-start: 0.5em;
        margin-block-end: 0.5em;
    }

    & p {
        margin-block-start: 0.5em;
        margin-block-end: 0.5em;
        font-size: 14px;
    }

    & a {
        color: ${(props) => props.theme.colors.prime1};

        &:visited {
            color: ${(props) => props.theme.colors.prime1};
        }
    }

    & h1 {
        font-size: 18px;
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
        font-size: 17px;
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
`
