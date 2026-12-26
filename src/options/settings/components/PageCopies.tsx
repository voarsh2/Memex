import * as React from 'react'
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
    PageVersionSettings & {
        ready: boolean
        writing: ReadonlySet<keyof PageVersionSettings>
    }
> {
    state: PageVersionSettings & {
        ready: boolean
        writing: ReadonlySet<keyof PageVersionSettings>
    } = {
        ready: false,
        writing: new Set(),
        copyOnSave: true,
        copyOnVisit: true,
        copyWhenChanged: true,
    }

    private settings = createPageVersionSettings(chrome.storage.local)
    private writing = new Set<keyof PageVersionSettings>()
    private isMounted = false

    async componentDidMount() {
        this.isMounted = true
        const values = await Promise.all(
            OPTIONS.map(async ([key]) => [
                key,
                (await this.settings.get(key)) !== false,
            ]),
        )
        if (!this.isMounted) {
            return
        }
        this.setState({
            ready: true,
            ...Object.fromEntries(values),
        } as PageVersionSettings & {
            ready: boolean
            writing: ReadonlySet<keyof PageVersionSettings>
        })
    }

    componentWillUnmount() {
        this.isMounted = false
    }

    private toggle = async (key: keyof PageVersionSettings) => {
        if (!this.isMounted || !this.state.ready || this.writing.has(key)) {
            return
        }
        const value = !this.state[key]
        this.writing.add(key)
        this.setState((state) => ({
            writing: new Set(state.writing).add(key),
        }))
        try {
            await this.settings.set(key, value)
            if (this.isMounted) {
                this.setState({ [key]: value })
            }
        } catch {
            // Keep the previous value when browser storage rejects the write.
        } finally {
            this.writing.delete(key)
            if (this.isMounted) {
                this.setState((state) => {
                    const writing = new Set(state.writing)
                    writing.delete(key)
                    return { writing }
                })
            }
        }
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
                            isDisabled={
                                !this.state.ready || this.state.writing.has(key)
                            }
                            handleChange={() => this.toggle(key)}
                            label={label}
                        />
                    </CheckBoxRow>
                ))}
            </SettingSection>
        )
    }
}
