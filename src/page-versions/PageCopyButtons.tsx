import React, { useEffect, useState } from 'react'
import * as icons from 'src/common-ui/components/design-library/icons'
import Icon from '@worldbrain/memex-common/ts/common-ui/components/icon'
import { TooltipBox } from '@worldbrain/memex-common/ts/common-ui/components/tooltip-box'
import { getUnderlyingResourceUrl } from 'src/util/uri-utils'
import type { PageVersionsRemoteInterface } from './types'

const SAVE = 'Save a new copy of this page'

/** On the ribbon of a live page: keep it as it is now, or see earlier copies */
export default function PageCopyButtons(props: {
    /** Handed down, as this bundle has no way to the background itself */
    pageVersions: PageVersionsRemoteInterface
    getRootElement?: () => HTMLElement
}) {
    const [message, setMessage] = useState(SAVE)
    const [hasCopies, setHasCopies] = useState(false)
    // Not on the PDF reader or a saved copy, which are this extension's pages
    const isWebPage = /^https?:$/.test(window.location.protocol)

    useEffect(() => {
        if (!isWebPage) {
            return
        }
        props.pageVersions
            .listPageVersions(window.location.href)
            .then((copies) => setHasCopies(copies.length > 0))
            .catch(() => setHasCopies(true))
    }, [])

    const save = async () => {
        setMessage('Saving a copy…')
        const result = await props.pageVersions.saveNewCopy()
        if (!result) {
            setMessage('Could not save a copy')
            return
        }
        setHasCopies(true)
        const when = new Date(result.capturedAt).toLocaleString()
        setMessage(
            result.isNew ? 'Copy saved' : 'No change since the copy of ' + when,
        )
    }

    if (!isWebPage) {
        return null
    }
    return (
        <>
            <TooltipBox
                tooltipText={message}
                placement="left"
                getPortalRoot={props.getRootElement}
            >
                <Icon
                    filePath={icons.cameraIcon}
                    heightAndWidth="22px"
                    padding="5px"
                    onClick={save}
                />
            </TooltipBox>
            {hasCopies && (
                <TooltipBox
                    tooltipText="Saved copies of this page"
                    placement="left"
                    getPortalRoot={props.getRootElement}
                >
                    <Icon
                        filePath={icons.clock}
                        heightAndWidth="22px"
                        padding="5px"
                        onClick={() =>
                            props.pageVersions.openPageVersion({
                                url: getUnderlyingResourceUrl(
                                    window.location.href,
                                ),
                            })
                        }
                    />
                </TooltipBox>
            )}
        </>
    )
}
