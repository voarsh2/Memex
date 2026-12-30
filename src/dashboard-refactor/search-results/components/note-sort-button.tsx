import React, { useRef, useState } from 'react'
import styled from 'styled-components'
import { PopoutBox } from '@worldbrain/memex-common/ts/common-ui/components/popout-box'
import { PrimaryAction } from '@worldbrain/memex-common/ts/common-ui/components/PrimaryAction'
import {
    defaultSortingMenuItems,
    SortingDropdownMenuBtn,
} from 'src/sidebar/annotations-sidebar/components/SortingDropdownMenu'
import type { AnnotationsSorter } from 'src/sidebar/annotations-sidebar/sorting'

// The first is how results list notes until another is chosen
const ITEMS = [
    { name: 'Last edited (new → old)', sortingFn: undefined },
    ...defaultSortingMenuItems,
]

/** The notes sidebar's sort menu, for the notes listed under a result */
export default function NoteSortButton(props: {
    sorter?: AnnotationsSorter
    onSelect: (sorter?: AnnotationsSorter) => void
    getRootElement?: () => HTMLElement
}) {
    const [isOpen, setOpen] = useState(false)
    const anchor = useRef<HTMLDivElement>(null)

    return (
        <Container>
            <PrimaryAction
                icon="sort"
                iconSize="18px"
                size="small"
                type="tertiary"
                label="Sort"
                padding="0px 6px 0 0"
                innerRef={anchor}
                onClick={() => setOpen(true)}
            />
            {isOpen && (
                <PopoutBox
                    targetElementRef={anchor.current}
                    placement="bottom-end"
                    offsetY={5}
                    strategy="fixed"
                    width="fit-content"
                    closeComponent={() => setOpen(false)}
                    getPortalRoot={props.getRootElement}
                >
                    <SortingDropdownMenuBtn
                        menuItems={ITEMS}
                        initSelectedIndex={ITEMS.findIndex(
                            (item) => item.sortingFn === props.sorter,
                        )}
                        onMenuItemClick={({ sortingFn }) => {
                            props.onSelect(sortingFn)
                            setOpen(false)
                        }}
                    />
                </PopoutBox>
            )}
        </Container>
    )
}

const Container = styled.div`
    display: flex;
    justify-content: flex-end;
    width: 100%;
`
