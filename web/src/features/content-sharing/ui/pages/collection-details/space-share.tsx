import React, { useCallback, useEffect, useRef, useState } from 'react'
import styled from 'styled-components'
import { PrimaryAction } from '@worldbrain/memex-common/ts/common-ui/components/PrimaryAction'
import TextField from '@worldbrain/memex-common/ts/common-ui/components/text-field'
import { getListShareUrl } from '@worldbrain/memex-common/ts/content-sharing/utils'
import type { ClipboardServiceInterface } from '@worldbrain/memex-common/ts/services/clipboard/types'
import type {
    ServerLibrary,
    SpaceShare,
} from '../../../../../services/server/library'

type SpaceSharingLibrary = Pick<ServerLibrary, 'spaceShare' | 'setSpaceShare'>

interface Props {
    library: SpaceSharingLibrary
    clipboard: ClipboardServiceInterface
    spaceId: string
    onInviteLinks: () => void
}

/**
 * Who can open one of your own spaces, and the address to give them. The same
 * choice as in the extension's sharing menu, with its share window for the
 * links which invite.
 */
export default function SpaceShareBox({
    library,
    clipboard,
    spaceId,
    onInviteLinks,
}: Props) {
    const [share, setShare] = useState<SpaceShare | null>()
    const [busy, setBusy] = useState(true)
    const [copied, setCopied] = useState(false)
    const [error, setError] = useState<string>()
    const copiedTimer = useRef<ReturnType<typeof setTimeout>>()
    const mounted = useRef(true)

    useEffect(() => {
        mounted.current = true
        return () => {
            mounted.current = false
            clearTimeout(copiedTimer.current)
        }
    }, [])

    const run = useCallback(async (load: () => Promise<SpaceShare | null>) => {
        setBusy(true)
        setCopied(false)
        setError(undefined)
        try {
            const nextShare = await load()
            if (mounted.current) {
                setShare(nextShare)
                setBusy(false)
            }
        } catch (cause) {
            if (mounted.current) {
                setBusy(false)
                setError(
                    cause instanceof Error
                        ? cause.message
                        : 'Could not update sharing',
                )
            }
        }
    }, [])

    useEffect(() => {
        void run(() => library.spaceShare(spaceId))
    }, [library, run, spaceId])

    const choose = (isPrivate: boolean) => () =>
        run(() => library.setSpaceShare(spaceId, isPrivate))

    const copyLink = async (link: string) => {
        try {
            await clipboard.copy(link)
            if (!mounted.current) {
                return
            }
            setCopied(true)
            clearTimeout(copiedTimer.current)
            copiedTimer.current = setTimeout(() => setCopied(false), 2000)
        } catch (cause) {
            if (!mounted.current) {
                return
            }
            setError(
                cause instanceof Error ? cause.message : 'Could not copy link',
            )
        }
    }

    const isPublic = share != null && !share.isPrivate
    const link = share && getListShareUrl({ remoteListId: share.id })

    return (
        <Box>
            <Choices>
                <PrimaryAction
                    size="medium"
                    type={isPublic ? 'tertiary' : 'forth'}
                    disabled={busy}
                    label="Private"
                    onClick={choose(true)}
                />
                <PrimaryAction
                    size="medium"
                    type={isPublic ? 'forth' : 'tertiary'}
                    disabled={busy}
                    label="Anyone with the link"
                    onClick={choose(false)}
                />
            </Choices>
            <Text>
                {busy
                    ? 'Saving…'
                    : isPublic
                      ? 'Anyone with this link can read the space, its pages and its shared notes.'
                      : 'Only you can open this space.'}
            </Text>
            {isPublic && link && (
                <Link>
                    <TextField textColor="greyScale6" value={link} />
                    <PrimaryAction
                        icon={copied ? 'check' : 'copy'}
                        size="medium"
                        type="primary"
                        label={copied ? 'Copied' : 'Copy Link'}
                        onClick={() => copyLink(link)}
                    />
                </Link>
            )}
            <PrimaryAction
                size="medium"
                type="tertiary"
                disabled={busy}
                label="Invite links"
                onClick={onInviteLinks}
            />
            {error && <ErrorText>{error}</ErrorText>}
        </Box>
    )
}

const Box = styled.div`
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 15px;
    width: 380px;
    font-family: ${(props) => props.theme.fonts.primary};
    font-size: 14px;
`
const Choices = styled.div`
    display: flex;
    gap: 5px;
`
const Link = styled.div`
    display: flex;
    gap: 5px;
    align-items: center;
`
const Text = styled.div`
    color: ${(props) => props.theme.colors.greyScale6};
`
const ErrorText = styled.div`
    color: ${(props) => props.theme.colors.warning};
`
