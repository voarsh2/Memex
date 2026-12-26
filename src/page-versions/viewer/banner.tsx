import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import styled, { StyleSheetManager, ThemeProvider } from 'styled-components'
import { PrimaryAction } from '@worldbrain/memex-common/ts/common-ui/components/PrimaryAction'
import type { PageArchive } from '@worldbrain/memex-common/ts/page-versions/types'
import {
    loadThemeVariant,
    theme,
} from 'src/common-ui/components/design-library/theme'
import type { PageVersionsRemoteInterface, PageVersionSummary } from '../types'
import { dismissOnNextClick } from './dismiss'
import {
    invalidatePageVersionAvailability,
} from '../usePageVersionAvailability'

interface Props {
    archive: PageArchive
    copies: PageVersionSummary[]
    shownId: string
    background: PageVersionsRemoteInterface
}

const POPUP = 'Remove a popup'

/** Which copy is shown: when it was saved, and what can be done with it */
function Banner({ archive, copies, shownId, background }: Props) {
    const [popupLabel, setPopupLabel] = useState(POPUP)
    const [isConfirming, setConfirming] = useState(false)
    const [isDeleting, setDeleting] = useState(false)
    const [error, setError] = useState<string>(null)
    const dismissCleanup = React.useRef<(() => void) | undefined>()

    useEffect(() => () => dismissCleanup.current?.(), [])

    const reloadAt = (params: Record<string, string>) => {
        location.hash = new URLSearchParams(params).toString()
        location.reload()
    }
    const dismiss = () => {
        setPopupLabel('Now click the popup')
        const cleanup = dismissOnNextClick((wasHidden) => {
            setPopupLabel(wasHidden ? POPUP : 'That is part of the page')
            dismissCleanup.current = undefined
        })
        dismissCleanup.current = cleanup
    }
    const remove = async () => {
        if (isDeleting) {
            return
        }
        if (!isConfirming) {
            setConfirming(true)
            return
        }
        setDeleting(true)
        try {
            await background.deletePageVersion(shownId)
            invalidatePageVersionAvailability(background, archive.url)
        } catch (err) {
            setError(`The copy could not be deleted: ${err.message}`)
            setDeleting(false)
            return
        }
        reloadAt({ url: archive.url })
    }

    return (
        <Bar>
            <span>
                As saved on {new Date(archive.capturedAt).toLocaleString()} from{' '}
                <Link href={archive.url}>{archive.url}</Link>
            </span>
            {copies.length > 1 && (
                <label>
                    {copies.length} copies:{' '}
                    <Copies
                        id="copies"
                        value={shownId}
                        onChange={(e) => reloadAt({ id: e.target.value })}
                    >
                        {copies.map((copy) => (
                            <option key={copy.id} value={copy.id}>
                                {new Date(copy.capturedAt).toLocaleString()}
                            </option>
                        ))}
                    </Copies>
                </label>
            )}
            <span id="dismiss">
                <PrimaryAction
                    type="forth"
                    size="small"
                    label={popupLabel}
                    onClick={dismiss}
                />
            </span>
            <span id="delete">
                <PrimaryAction
                    type="forth"
                    size="small"
                    label={
                        isConfirming
                            ? 'Yes, delete this copy'
                            : 'Delete this copy'
                    }
                    disabled={isDeleting}
                    onClick={remove}
                />
            </span>
            {isConfirming && (
                <PrimaryAction
                    type="tertiary"
                    size="small"
                    label="Cancel"
                    onClick={() => setConfirming(false)}
                />
            )}
            {(error || isConfirming) && (
                <Warning>
                    {error ??
                        'Your notes are kept, but a highlight whose text is only in this copy can no longer be shown in place.'}
                </Warning>
            )}
        </Bar>
    )
}

/** In a shadow root beside the page: its text stays as it was saved */
export async function showBanner(props: Props) {
    const host = document.createElement('div')
    host.id = 'memex-saved-copy'
    const root = host.attachShadow({ mode: 'open' })
    const mount = root.appendChild(document.createElement('div'))
    document.documentElement.append(host)
    const variant = await loadThemeVariant()
    createRoot(mount).render(
        <StyleSheetManager target={root as any}>
            <ThemeProvider theme={theme({ variant })}>
                <Banner {...props} />
            </ThemeProvider>
        </StyleSheetManager>,
    )
}

const Bar = styled.div`
    all: initial;
    position: fixed;
    left: 12px;
    bottom: 12px;
    z-index: 2147483000;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    grid-gap: 10px;
    max-width: 60vw;
    padding: 8px 14px;
    border-radius: 8px;
    border: 1px solid ${(props) => props.theme.colors.greyScale3};
    background: ${(props) => props.theme.colors.greyScale1};
    color: ${(props) => props.theme.colors.greyScale6};
    font-family: ${(props) => props.theme.fonts.primary};
    font-size: 13px;
`
const Link = styled.a`
    color: ${(props) => props.theme.colors.prime1};
    word-break: break-all;
`
const Copies = styled.select`
    background: ${(props) => props.theme.colors.greyScale2};
    color: ${(props) => props.theme.colors.white};
    border: 1px solid ${(props) => props.theme.colors.greyScale3};
    border-radius: 5px;
    padding: 2px 6px;
    font: inherit;
`
const Warning = styled.span`
    flex-basis: 100%;
    color: ${(props) => props.theme.colors.warning};
`
