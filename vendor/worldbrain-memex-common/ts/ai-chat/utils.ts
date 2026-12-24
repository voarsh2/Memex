/// Helper functions

import { marked } from 'marked'

export function convertLinksInAIResponse(
    response: string,
    doMarkdownConversaion: boolean,
) {
    let content = response
    if (doMarkdownConversaion) {
        content = marked.parse(response)
    }

    const regexForMarkDownLinks = /\[([^\]]+)\]\((https?:\/\/[^\s]+)\)/g
    if (content.match(regexForMarkDownLinks)) {
        content = content.replace(
            /\[([^\]]+)\]\((https?:\/\/[^\s]+)\)/g,
            '<a href="$2">$1</a>',
        )
    }
    return content
}
