import React from 'react'
import Icon from '@worldbrain/memex-common/ts/common-ui/components/icon'
import { TooltipBox } from '@worldbrain/memex-common/ts/common-ui/components/tooltip-box'
import IconButton from 'src/common-ui/components/IconButton'

/** On a search result or note: show the page as it was saved */
export default function ViewSavedCopyButton(props: {
    onClick: React.MouseEventHandler
    getRootElement?: () => HTMLElement
    borderColor?: 'transparent'
    hoverOff?: boolean
}) {
    return (
        <TooltipBox
            tooltipText="View page as saved"
            placement="bottom"
            getPortalRoot={props.getRootElement}
        >
            <IconButton aria-label="View page as saved" onClick={props.onClick}>
                <Icon
                    filePath="clock"
                    heightAndWidth="20px"
                    borderColor={props.borderColor}
                    hoverOff={props.hoverOff}
                />
            </IconButton>
        </TooltipBox>
    )
}
