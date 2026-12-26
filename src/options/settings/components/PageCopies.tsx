import React from 'react'
import Checkbox from 'src/common-ui/components/Checkbox'
import SettingSection from '@worldbrain/memex-common/ts/common-ui/components/setting-section'
import CheckBoxRow from './CheckBoxRow'
import { createPageVersionSettings } from 'src/page-versions/settings'
import type { PageVersionSettings } from 'src/page-versions/types'

const OPTIONS: Array<[keyof PageVersionSettings, string]> = [
    ['copyOnSave', 'When I save or annotate a page'],
    ['copyOnVisit', 'When I visit a saved page which has no copy yet'],
    [
        'copyWhenChanged',
        'When I visit a saved page which has changed, at most once a week',
    ],
]

export default class PageCopies extends React.Component<
    {},
    PageVersionSettings
> {
    state: PageVersionSettings = {
        copyOnSave: true,
        copyOnVisit: true,
        copyWhenChanged: true,
    }

    private settings = createPageVersionSettings(chrome.storage.local)

    async componentDidMount() {
        for (const [key] of OPTIONS) {
            this.setState({ [key]: (await this.settings.get(key)) !== false })
        }
    }

    private toggle = async (key: keyof PageVersionSettings) => {
        const value = !this.state[key]
        await this.settings.set(key, value)
        this.setState({ [key]: value })
    }

    render() {
        return (
            <SettingSection
                title={'Saved page copies'}
                description={
                    'Keep a copy of a page as it looked, to read again if it changes or disappears.'
                }
                icon={'clock'}
            >
                {OPTIONS.map(([key, label]) => (
                    <CheckBoxRow key={key}>
                        <Checkbox
                            id={`page-copies-${key}`}
                            isChecked={this.state[key]}
                            handleChange={() => this.toggle(key)}
                            label={label}
                        />
                    </CheckBoxRow>
                ))}
            </SettingSection>
        )
    }
}
