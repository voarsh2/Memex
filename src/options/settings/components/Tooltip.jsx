import React from 'react'

import Checkbox from 'src/common-ui/components/Checkbox'
import * as utils from 'src/in-page-ui/tooltip/utils'
import * as tooltipConstants from 'src/in-page-ui/tooltip/constants'
import SettingSection from '@worldbrain/memex-common/ts/common-ui/components/setting-section'
import CheckBoxRow from './CheckBoxRow'

class Tooltip extends React.Component {
    state = {
        tooltip: tooltipConstants.TOOLTIP_DEFAULT_OPTION,
        autoHighlight: tooltipConstants.AUTO_HIGHLIGHT_DEFAULT_OPTION,
    }

    async componentDidMount() {
        this.setState({
            tooltip: await utils.getTooltipState(),
            autoHighlight: await utils.getAutoHighlightState(),
        })
    }

    renderToggle(id, key, save, label) {
        return (
            <CheckBoxRow>
                <Checkbox
                    id={id}
                    isChecked={this.state[key]}
                    handleChange={async () => {
                        const value = !this.state[key]
                        await save(value)
                        this.setState({ [key]: value })
                    }}
                    label={label}
                />
            </CheckBoxRow>
        )
    }

    render() {
        return (
            <SettingSection
                title={'Highlights & Annotations'}
                description={
                    'Show a tooltip when selecting Text on web pages and PDFs, or use keyboard shortcuts'
                }
                icon={'highlight'}
            >
                {this.renderToggle(
                    'show-memex-link',
                    'tooltip',
                    utils.setTooltipState,
                    'Show Tooltip',
                )}
                {this.renderToggle(
                    'auto-highlight',
                    'autoHighlight',
                    utils.setAutoHighlightState,
                    'Highlight text as soon as I select it',
                )}
            </SettingSection>
        )
    }
}
export default Tooltip
