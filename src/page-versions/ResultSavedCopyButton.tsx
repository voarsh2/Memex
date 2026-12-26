import React, { useEffect, useState } from 'react'
import ViewSavedCopyButton from './ViewSavedCopyButton'
import type { PageVersionsRemoteInterface } from './types'

/** On a search result, offered only if a copy of the page was saved */
export default function ResultSavedCopyButton(props: {
    url: string
    pageVersions: PageVersionsRemoteInterface
    getRootElement?: () => HTMLElement
}) {
    const [hasCopies, setHasCopies] = useState(false)

    useEffect(() => {
        let isGone = false
        props.pageVersions
            .listPageVersions(props.url)
            // The viewer says so if there turns out to be none
            .then((copies) => !isGone && setHasCopies(copies.length > 0))
            .catch(() => !isGone && setHasCopies(true))
        return () => {
            isGone = true
        }
    }, [props.url])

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
