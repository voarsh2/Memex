import type { Anchor } from './types'
import { getAnchorSelector } from './utils'

// This should work with both extension Annotations and cloud SharedAnnotations
type SortableAnnotation = {
    selector?: string | Anchor
    createdWhen?: Date | number
}

export type AnnotationsSorter = (
    a: SortableAnnotation,
    b: SortableAnnotation,
) => number

export const sortByPagePosition: AnnotationsSorter = (a, b) => {
    const selectorA = parseSelectorIfNeeded(a)
    const selectorB = parseSelectorIfNeeded(b)

    if (!selectorA && !selectorB) {
        return 0
    }
    if (!selectorA) {
        return -100000
    }
    if (!selectorB) {
        return 100000
    }

    return (
        getAnchorSelector(selectorA, 'TextPositionSelector').start -
        getAnchorSelector(selectorB, 'TextPositionSelector').start
    )
}

export const sortByCreatedTime: AnnotationsSorter = (a, b) =>
    new Date(a.createdWhen).getTime() - new Date(b.createdWhen).getTime()

const parseSelectorIfNeeded = ({
    selector,
}: SortableAnnotation): Anchor | null => {
    if (typeof selector === 'string') {
        try {
            return JSON.parse(selector)
        } catch (err) {
            return null
        }
    }
    return selector
}
