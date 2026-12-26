import React, { useState } from 'react'
import * as icons from 'src/common-ui/components/design-library/icons'
import Icon from '@worldbrain/memex-common/ts/common-ui/components/icon'
import { TooltipBox } from '@worldbrain/memex-common/ts/common-ui/components/tooltip-box'
import { getUnderlyingResourceUrl } from 'src/util/uri-utils'
import type { PageVersionsRemoteInterface } from './types'
import PageVersionIconButton from './PageVersionIconButton'
import {
    invalidatePageVersionAvailability,
    usePageVersionAvailability,
} from './usePageVersionAvailability'

const SAVE = 'Save a new copy of this page'

/** On the ribbon of a live page: keep it as it is now, or see earlier copies */
export default function PageCopyButtons(props: {
    /** Handed down, as this bundle has no way to the background itself */
    pageVersions?: PageVersionsRemoteInterface
    getRootElement?: () => HTMLElement
}) {
    const [message, setMessage] = useState(SAVE)
    const [savedDuringSession, setSavedDuringSession] = useState(false)
    const [isSaving, setIsSaving] = useState(false)
    // Not on the PDF reader or a saved copy, which are this extension's pages
    const isWebPage = /^https?:$/.test(window.location.protocol)
    const availability = usePageVersionAvailability(
        props.pageVersions,
        window.location.href,
        isWebPage,
    )
    const hasCopies = savedDuringSession || availability === 'available'

    const save = async () => {
        if (isSaving || !props.pageVersions) {
            return
        }
        setIsSaving(true)
        setMessage('Saving a copy…')
        try {
            const result = await props.pageVersions.saveNewCopy()
            if (!result) {
                setMessage('Could not save a copy')
                return
            }
            invalidatePageVersionAvailability(
                props.pageVersions,
                window.location.href,
            )
            setSavedDuringSession(true)
            const when = new Date(result.capturedAt).toLocaleString()
            setMessage(
                result.isNew
                    ? 'Copy saved'
                    : 'No change since the copy of ' + when,
            )
        } catch {
            setMessage('Could not save a copy')
        } finally {
            setIsSaving(false)
        }
    }

    if (!isWebPage || !props.pageVersions) {
        return null
    }
    return (
        <>
            <TooltipBox
                tooltipText={message}
                placement="left"
                getPortalRoot={props.getRootElement}
            >
                <PageVersionIconButton
                    type="button"
                    aria-label={SAVE}
                    disabled={isSaving}
                    onClick={save}
                >
                    <Icon
                        filePath={icons.cameraIcon}
                        heightAndWidth="22px"
                        padding="5px"
                        hoverOff={isSaving}
                    />
                </PageVersionIconButton>
            </TooltipBox>
            {hasCopies && (
                <TooltipBox
                    tooltipText="Saved copies of this page"
                    placement="left"
                    getPortalRoot={props.getRootElement}
                >
                    <PageVersionIconButton
                        type="button"
                        aria-label="Saved copies of this page"
                        onClick={() =>
                            props.pageVersions.openPageVersion({
                                url: getUnderlyingResourceUrl(
                                    window.location.href,
                                ),
                            })
                        }
                    >
                        <Icon
                            filePath={icons.clock}
                            heightAndWidth="22px"
                            padding="5px"
                        />
                    </PageVersionIconButton>
                </TooltipBox>
            )}
        </>
    )
}
