import React from 'react'
import Icon from '@worldbrain/memex-common/ts/common-ui/components/icon'
import { TooltipBox } from '@worldbrain/memex-common/ts/common-ui/components/tooltip-box'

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
            <Icon
                onClick={props.onClick}
                filePath="clock"
                heightAndWidth="20px"
                borderColor={props.borderColor}
                hoverOff={props.hoverOff}
            />
        </TooltipBox>
    )
}
