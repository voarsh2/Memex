import fromPairs from 'lodash/fromPairs'
import {
    AnnotationConversationState,
    AnnotationConversationStates,
    NewReplyState,
} from './types'

export function getInitialNewReplyState(): NewReplyState {
    return {
        saveState: 'pristine',
        editing: false,
        content: '',
        showReplyError: false,
    }
}

export function getInitialAnnotationConversationState(): AnnotationConversationState {
    return {
        loadState: 'pristine',
        expanded: false,
        newReply: getInitialNewReplyState(),
        replies: [],
        hasThreadLoadLoadState: 'running',
    }
}

export function getInitialAnnotationConversationStates(
    annotations: Array<{ linkId: string }>,
    buildConversationId?: (annotationId: string) => string,
): AnnotationConversationStates {
    return fromPairs(
        annotations.map((annotation) => [
            buildConversationId?.(annotation.linkId) ?? annotation.linkId,
            getInitialAnnotationConversationState(),
        ]),
    )
}
