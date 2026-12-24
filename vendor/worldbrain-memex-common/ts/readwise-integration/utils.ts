import type {
    PersonalAnnotation,
    PersonalContentMetadata,
    PersonalTag,
    PersonalContentLocator,
    PersonalAnnotationSelector,
    PersonalList,
} from '../web-interface/types/storex-generated/personal-cloud'
import type { ReadwiseHighlight } from './api/types'
import type { Anchor } from '../annotations/types'
import { getAnchorSelector } from '../annotations/utils'
import TurndownService from 'turndown'
import replaceImgSrcWithFunctionOutputNode from '../annotations/replaceImgSrcWithCloudAddressNode'

interface RequiredHighlightData {
    metadata: PersonalContentMetadata
    locator: PersonalContentLocator
    annotation: PersonalAnnotation
    lists: Pick<PersonalList, 'name'>[]
    tags: Pick<PersonalTag, 'name'>[]
    selector?: PersonalAnnotationSelector
}

export function cloudDataToReadwiseHighlight(
    {
        annotation,
        metadata,
        selector,
        locator,
        lists,
        tags,
    }: RequiredHighlightData,
    env: 'dev' | 'staging' | 'production',
): ReadwiseHighlight {
    if (annotation.body != null) {
        annotation.body = replaceImgSrcWithFunctionOutputNode(
            annotation.body,
            env,
        )
    }
    if (annotation.comment != null) {
        annotation.comment = replaceImgSrcWithFunctionOutputNode(
            annotation.comment,
            env,
        )
    }

    return {
        title: metadata.title ?? locator.location,
        source_url: locator.originalLocation,
        source_type: 'article',
        note: formatReadwiseHighlightNote(
            convertHTMLintoMarkdown(annotation?.comment),
            [...tags.map((tag) => tag.name), ...lists.map((list) => list.name)],
        ),
        highlighted_at: new Date(annotation.createdWhen),
        text: annotation.body?.length
            ? convertHTMLintoMarkdown(annotation.body)
            : formatReadwiseHighlightTime(new Date(annotation.createdWhen)),
        location_type: 'order',
        location: formatReadwiseHighlightLocation(selector?.selector),
    }
}

export const formatReadwiseHighlightNote = (
    comment: string = '',
    tags: string[] = [],
): string => {
    if (!comment.length && !tags.length) {
        return undefined
    }

    let text = ''
    if (tags.length) {
        text += '.' + tags.map(formatReadwiseHighlightTag).join(' .') + '\n'
    }

    if (comment.length) {
        text += comment
    }

    if (tags.length) {
        text += '\n' + tags.map(formatReadwiseHighlightTagForDisplay).join(' ')
    }

    return text
}

export const formatReadwiseHighlightTime = (createdWhen = new Date()) => {
    const padNumber = (num: number) =>
        num.toString().length < 2 ? '0' + num : num

    const date =
        createdWhen.getFullYear() +
        '-' +
        padNumber(createdWhen.getMonth() + 1) +
        '-' +
        padNumber(createdWhen.getDate())

    const time =
        padNumber(createdWhen.getHours()) +
        ':' +
        padNumber(createdWhen.getMinutes()) +
        ':' +
        padNumber(createdWhen.getSeconds())
    return 'Memex note from: ' + date + ' ' + time
}

export const formatReadwiseHighlightLocation = (
    anchor?: Anchor,
): number | undefined =>
    anchor ? getAnchorSelector(anchor, 'TextPositionSelector').start : undefined

export const formatReadwiseHighlightTag = (tag: string): string =>
    tag.replace(/\s+/g, '-')

export const formatReadwiseHighlightTagForDisplay = (tag: string): string =>
    /\s+/.test(tag) ? `[[${tag}]]` : `#${tag}`

function convertHTMLintoMarkdown(html: string = ''): string {
    const turndownService = new TurndownService({
        headingStyle: 'atx',
        hr: '---',
        codeBlockStyle: 'fenced',
    })
    let markdown = turndownService.turndown(html)
    // Replace escaping backslashes with nothing
    markdown = markdown.replace(/\\(.)/g, '$1')
    return markdown
}
