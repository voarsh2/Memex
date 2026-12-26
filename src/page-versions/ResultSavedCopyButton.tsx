import React from 'react'
import ViewSavedCopyButton from './ViewSavedCopyButton'
import type { PageVersionsRemoteInterface } from './types'
import { usePageVersionAvailability } from './usePageVersionAvailability'

/** On a search result, offered only if a copy of the page was saved */
export default function ResultSavedCopyButton(props: {
    url: string
    pageVersions: PageVersionsRemoteInterface
    getRootElement?: () => HTMLElement
}) {
    const hasCopies =
        usePageVersionAvailability(props.pageVersions, props.url) ===
        'available'

    if (!hasCopies) {
        return null
    }
    return (
        <ViewSavedCopyButton
            getRootElement={props.getRootElement}
            onClick={(event) => {
                event.preventDefault()
                event.stopPropagation()
                props.pageVersions.openPageVersion({ url: props.url })
            }}
        />
    )
}
