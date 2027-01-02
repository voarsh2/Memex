import React, { useEffect, useRef, useState } from 'react'
import styled from 'styled-components'
import { PrimaryAction } from '../../common-ui/components/PrimaryAction'
import { PopoutBox } from '../../common-ui/components/popout-box'
import type { ConsumptionFilter } from '../filter'

export interface ConsumptionFilterControlProps {
    value?: ConsumptionFilter
    onChange: (value?: ConsumptionFilter) => void
    getRootElement: () => HTMLElement
}

const options: Array<{ value?: ConsumptionFilter; label: string }> = [
    { label: 'All progress' },
    { value: 'in-progress', label: 'In progress' },
    { value: 'completed', label: 'Completed' },
    { value: 'not-started', label: 'Not started' },
]

/** Shared presentation only: search state and persistence remain with each surface. */
export function ConsumptionFilterControl({
    value, onChange, getRootElement,
}: ConsumptionFilterControlProps) {
    const target = useRef<HTMLDivElement>(null)
    const menu = useRef<HTMLDivElement>(null)
    const [open, setOpen] = useState(false)
    useEffect(() => {
        if (open) {
            menu.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus()
        }
    }, [open])
    const closeAndFocus = () => {
        setOpen(false)
        target.current?.focus()
    }
    const label = value
        ? options.find(option => option.value === value)!.label
        : 'Progress'
    return (
        <Control data-testid="consumption-filter">
            <span data-testid="consumption-filter-trigger">
                <PrimaryAction
                    innerRef={target}
                    label={label}
                    icon="clock"
                    type="forth"
                    size="medium"
                    active={!!value || open}
                    aria-haspopup="menu"
                    aria-expanded={open}
                    onKeyDown={event => {
                        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                            event.preventDefault()
                            setOpen(true)
                        }
                    }}
                    fontColor="greyScale6"
                    iconColor="greyScale6"
                    onClick={() => setOpen(previous => !previous)}
                />
            </span>
            {open && (
                <PopoutBox
                    targetElementRef={target.current ?? undefined}
                    placement="bottom-start"
                    closeComponent={() => setOpen(false)}
                    getPortalRoot={getRootElement}
                >
                    <Menu
                        ref={menu}
                        role="menu"
                        aria-label="Progress"
                        data-testid="consumption-filter-menu"
                        onKeyDown={event => {
                            const items = [...(menu.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
                            const root = menu.current?.getRootNode() as Document | ShadowRoot
                            const index = items.indexOf(root?.activeElement as HTMLButtonElement)
                            let next: number | undefined
                            if (event.key === 'ArrowDown') next = (index + 1) % items.length
                            if (event.key === 'ArrowUp') next = (index - 1 + items.length) % items.length
                            if (event.key === 'Home') next = 0
                            if (event.key === 'End') next = items.length - 1
                            if (next != null) {
                                event.preventDefault()
                                items[next]?.focus()
                            } else if (event.key === 'Escape') {
                                event.preventDefault()
                                event.stopPropagation()
                                closeAndFocus()
                            }
                        }}
                    >
                        {options.map(option => (
                            <MenuItem
                                key={option.value ?? 'all'}
                                type="button"
                                role="menuitemradio"
                                aria-checked={option.value === value}
                                data-testid={`consumption-filter-${option.value ?? 'all'}`}
                                onClick={() => {
                                    onChange(option.value)
                                    closeAndFocus()
                                }}
                            >
                                {option.label}
                            </MenuItem>
                        ))}
                    </Menu>
                </PopoutBox>
            )}
        </Control>
    )
}

const Control = styled.div`
    display: inline-flex;
    align-items: center;
    min-width: 0;
    max-width: 100%;
`

const Menu = styled.div`
    box-sizing: border-box;
    min-width: 170px;
    max-width: calc(100vw - 40px);
    padding: 6px;
    border-radius: 8px;
    background: ${(props) => props.theme.colors.greyScale1};
    color: ${(props) => props.theme.colors.greyScale6};
`

const MenuItem = styled.button`
    display: block;
    width: 100%;
    min-height: 40px;
    border: 0;
    border-radius: 5px;
    padding: 8px 12px;
    text-align: left;
    font: inherit;
    font-size: 13px;
    background: transparent;
    color: inherit;
    cursor: pointer;

    &:hover, &:focus-visible {
        background: ${(props) => props.theme.colors.greyScale3};
    }
    &[aria-checked='true'] {
        color: ${(props) => props.theme.colors.prime1};
    }
`
