import React, { useEffect, useRef, useState } from 'react'
import styled from 'styled-components'
import { PrimaryAction } from '@worldbrain/memex-common/ts/common-ui/components/PrimaryAction'
import { PopoutBox } from '@worldbrain/memex-common/ts/common-ui/components/popout-box'
import { TooltipBox } from '@worldbrain/memex-common/ts/common-ui/components/tooltip-box'
import Icon from '@worldbrain/memex-common/ts/common-ui/components/icon'
import TextField from '@worldbrain/memex-common/ts/common-ui/components/text-field'
import type { PageVersionsRemoteInterface } from 'src/page-versions/types'
import { mayOpen } from 'src/page-versions/grabber'
import type { Watch, WatchTarget } from './types'

interface Props {
    target: WatchTarget
    watching: Pick<PageVersionsRemoteInterface, 'getWatch' | 'setWatch'>
    /** A labelled button for a header, or an icon among a result's actions */
    look: 'button' | 'icon'
    getRootElement?: () => HTMLElement
    /** So that what shows the button can stay while its menu is open */
    onMenuToggle?: (open: boolean) => void
}

/** Kept from the card or header underneath, which has its own clicks and keys */
const contain = (event: React.SyntheticEvent) => event.stopPropagation()

/** Turns watching of a page or space on and off, and takes what to look for */
export default function WatchButton(props: Props) {
    const { target, watching, onMenuToggle } = props
    const key = JSON.stringify(target)
    const [watch, setWatch] = useState<Watch | null>(null)
    const [lookFor, setLookFor] = useState('')
    const [open, setOpen] = useState(false)
    const [failed, setFailed] = useState(false)
    const anchor = useRef<HTMLDivElement>(null)

    useEffect(() => {
        let current = true
        setWatch(null)
        setLookFor('')
        watching.getWatch(target).then(
            (found) => {
                if (current) {
                    setWatch(found)
                    setLookFor(found?.lookFor ?? '')
                }
            },
            (err) => console.warn('Could not read the watch', err),
        )
        return () => {
            current = false
        }
    }, [key])

    const toggle = (next: boolean) => {
        setOpen(next)
        setFailed(false)
        onMenuToggle?.(next)
    }

    const save = async (next: Watch | null) => {
        try {
            await watching.setWatch({ target, watch: next })
            setWatch(next)
            setLookFor(next?.lookFor ?? '')
            toggle(false)
        } catch (err) {
            console.error('Could not save the watch', err)
            setFailed(true)
        }
    }

    const onClick = (event: React.MouseEvent) => {
        event.preventDefault()
        event.stopPropagation()
        toggle(!open)
    }

    const name = 'listId' in target ? 'Space' : 'page'
    return (
        <Anchor ref={anchor} onClick={contain}>
            {props.look === 'button' ? (
                <PrimaryAction
                    onClick={onClick}
                    size="medium"
                    type="tertiary"
                    icon="feed"
                    iconColor={watch ? 'prime1' : undefined}
                    label={watch ? 'Watching' : 'Watch'}
                />
            ) : (
                <TooltipBox
                    // Not over the menu it opens
                    tooltipText={
                        open
                            ? null
                            : watch
                              ? 'Watching for changes'
                              : 'Watch page'
                    }
                    placement="bottom"
                    getPortalRoot={props.getRootElement}
                >
                    <IconButton
                        type="button"
                        aria-label={watch ? 'Edit page watch' : 'Watch page'}
                        aria-haspopup="dialog"
                        aria-expanded={open}
                        onClick={onClick}
                    >
                        <Icon
                            heightAndWidth="20px"
                            icon="feed"
                            color={watch ? 'prime1' : undefined}
                        />
                    </IconButton>
                </TooltipBox>
            )}
            {open && (
                <PopoutBox
                    targetElementRef={anchor.current}
                    placement="bottom-end"
                    offsetY={8}
                    closeComponent={() => toggle(false)}
                    getPortalRoot={props.getRootElement}
                >
                    <Menu
                        onClick={contain}
                        onKeyDown={contain}
                        onKeyUp={contain}
                    >
                        <Title>
                            {watch ? `Watching this ${name}` : `Watch ${name}`}
                        </Title>
                        <Explanation>
                            {'pageUrl' in target && !mayOpen(target.pageUrl)
                                ? 'This address is not opened in the background, so changes are only noticed when you visit it.'
                                : 'Saved pages are rechecked daily in a background tab, and changes show up under Notifications.'}
                        </Explanation>
                        <TextField
                            value={lookFor}
                            placeholder="Only tell me about… (optional)"
                            onChange={(event) => setLookFor(event.target.value)}
                            onKeyDown={(event) => {
                                if (event.key === 'Enter') {
                                    void save({ lookFor })
                                }
                            }}
                            autoFocus
                            width="100%"
                        />
                        {lookFor.trim() && (
                            <Explanation>
                                Your AI model reads the changed text to decide.
                            </Explanation>
                        )}
                        {failed && (
                            <Explanation>
                                Could not save. Try again.
                            </Explanation>
                        )}
                        <Actions>
                            {watch && (
                                <PrimaryAction
                                    onClick={() => void save(null)}
                                    size="medium"
                                    type="tertiary"
                                    label="Stop watching"
                                />
                            )}
                            <PrimaryAction
                                onClick={() => void save({ lookFor })}
                                size="medium"
                                type="primary"
                                label={watch ? 'Save' : 'Watch'}
                            />
                        </Actions>
                    </Menu>
                </PopoutBox>
            )}
        </Anchor>
    )
}

const Anchor = styled.div`
    display: flex;
`

const IconButton = styled.button`
    display: flex;
    align-items: center;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    cursor: pointer;

    &:focus-visible {
        outline: 2px solid ${(props) => props.theme.colors.prime1};
        outline-offset: 2px;
    }
`

const Menu = styled.div`
    display: flex;
    flex-direction: column;
    grid-gap: 10px;
    width: 280px;
    padding: 15px;
    text-align: left;
    cursor: default;
`

const Title = styled.div`
    font-size: 14px;
    font-weight: 600;
    color: ${(props) => props.theme.colors.white};
`

const Explanation = styled.div`
    font-size: 12px;
    line-height: 17px;
    color: ${(props) => props.theme.colors.greyScale5};
`

const Actions = styled.div`
    display: flex;
    justify-content: flex-end;
    grid-gap: 5px;
`
