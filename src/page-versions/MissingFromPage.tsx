import React, { useEffect, useState } from 'react'
import styled from 'styled-components'
import { descriptorToRange } from '@worldbrain/memex-common/ts/annotations'
import type { Anchor } from '@worldbrain/memex-common/ts/annotations/types'
import { normalizeUrl } from '@worldbrain/memex-common/ts/url-utils/normalize'
import { getUnderlyingResourceUrl } from 'src/util/uri-utils'
import type { PageVersionsRemoteInterface, PageVersionSummary } from './types'

/** Pages fill in after loading, so the text is looked for more than once */
const LOOKS = 5
const BETWEEN_MS = 2000

/**
 * Says so when a highlight's text is not on the page it was made on, and which
 * saved copy has it. Keeps looking as the page changes, as when more comments
 * are loaded
 */
export default function MissingFromPage(props: {
    selector?: Anchor
    /** The normalised address of the highlight's page */
    pageUrl?: string
    /** The highlighted text, as HTML */
    quote?: string
    pageVersions?: PageVersionsRemoteInterface
}) {
    const [isMissing, setMissing] = useState(false)
    const [copy, setCopy] = useState<PageVersionSummary | null>(null)
    const descriptor = props.selector?.descriptor
    const isWebPage = /^https?:$/.test(window.location.protocol)

    useEffect(() => {
        let isGone = false
        let timer: ReturnType<typeof setTimeout> | null = null
        let looksLeft = LOOKS
        let observer: MutationObserver | null = null

        const later = () => {
            timer ??= setTimeout(look, BETWEEN_MS)
        }
        const look = async () => {
            timer = null
            const found = await descriptorToRange({
                descriptor,
                isPdf: false,
            }).catch(() => null)
            if (isGone) {
                return
            }
            if (found) {
                observer?.disconnect()
                setMissing(false)
                return
            }
            if (--looksLeft > 0) {
                later()
                return
            }
            setMissing(true)
            if (!observer) {
                observer = new MutationObserver(later)
                observer.observe(document.body, {
                    childList: true,
                    subtree: true,
                    characterData: true,
                })
            }
        }

        // PDF text is only laid out for the pages in view
        const isThisPage =
            !globalThis['PDFViewerApplication'] &&
            normalizeUrl(getUnderlyingResourceUrl(location.href)) ===
                props.pageUrl
        if (descriptor && isThisPage) {
            look()
        }
        return () => {
            isGone = true
            clearTimeout(timer)
            observer?.disconnect()
        }
    }, [descriptor, props.pageUrl])

    useEffect(() => {
        let isGone = false
        setCopy(null)
        if (isMissing && props.quote) {
            props.pageVersions
                ?.findPageCopy({ url: props.pageUrl, quote: props.quote })
                .then((found) => !isGone && setCopy(found))
                .catch(() => !isGone && setCopy(null))
        }
        return () => {
            isGone = true
        }
    }, [isMissing, props.quote, props.pageUrl, props.pageVersions])

    if (!isMissing) {
        return null
    }
    return (
        <Notice>
            {isWebPage
                ? 'Not found on this page as it is now'
                : 'Not found in this copy of the page'}
            {copy && (
                <CopyLink
                    type="button"
                    onClick={(event) => {
                        event.stopPropagation()
                        props.pageVersions.openPageVersion({
                            id: copy.id,
                            url: props.pageUrl,
                            quote: props.quote,
                        })
                    }}
                >
                    See it in the copy of{' '}
                    {new Date(copy.capturedAt).toLocaleString()}
                </CopyLink>
            )}
        </Notice>
    )
}

const Notice = styled.div`
    color: ${(props) => props.theme.colors.warning};
    font-size: 12px;
    padding: 4px 15px;
`
const CopyLink = styled.button`
    appearance: none;
    background: transparent;
    border: 0;
    color: ${(props) => props.theme.colors.prime1};
    cursor: pointer;
    display: block;
    font: inherit;
    padding: 0;
    text-align: left;

    &:focus-visible {
        outline: 2px solid currentColor;
        outline-offset: 2px;
    }
`
