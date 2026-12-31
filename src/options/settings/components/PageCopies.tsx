import * as React from 'react'
import styled from 'styled-components'
import Checkbox from 'src/common-ui/components/Checkbox'
import SettingSection from '@worldbrain/memex-common/ts/common-ui/components/setting-section'
import CheckBoxRow from './CheckBoxRow'
import {
    createPageVersionSettings,
    DEFAULT_RETENTION,
    getRetention,
} from 'src/page-versions/settings'
import type {
    RetentionPolicy,
    PageVersionSettings,
} from 'src/page-versions/types'

type ToggleSetting =
    | 'copyOnSave'
    | 'copyOnVisit'
    | 'copyWhenChanged'
    | 'grabInBackground'
    | 'judgeChanges'

const OPTIONS: Array<{
    key: ToggleSetting
    label: string
    hint?: string
    defaultValue: boolean
}> = [
    {
        key: 'copyOnSave',
        label: 'When I save or annotate a page',
        defaultValue: true,
    },
    {
        key: 'copyOnVisit',
        label: 'When I visit a saved page which has no copy yet',
        defaultValue: true,
    },
    {
        key: 'copyWhenChanged',
        label: 'When I visit a saved page which has changed, at most once a week',
        hint: 'Watched pages: at most once a day, even if unticked',
        defaultValue: true,
    },
    {
        key: 'grabInBackground',
        label: 'Recheck saved pages in the background (opens them in tabs)',
        hint: '10 pages every 30 minutes. Watched pages always are',
        defaultValue: false,
    },
    {
        key: 'judgeChanges',
        label: 'Let my AI model decide if a change is worth a copy (sends it the text)',
        hint: 'Only when text has changed. Watch prompts always use it',
        defaultValue: false,
    },
]

type RetentionSetting = 'pdfRetention' | 'archiveRetention'

const RETENTIONS: Array<{ key: RetentionSetting; label: string }> = [
    { key: 'pdfRetention', label: 'PDFs' },
    { key: 'archiveRetention', label: 'Web archives' },
]

class RetentionChoice extends React.Component<
    {
        id: string
        label: string
        policy: RetentionPolicy
        disabled: boolean
        onChange: (policy: RetentionPolicy) => Promise<void>
    },
    /** Typed into the days box, not saved yet */
    { daysDraft?: string }
> {
    state: { daysDraft?: string } = {}

    private changeMode = (event: React.ChangeEvent<HTMLSelectElement>) => {
        const { policy, onChange } = this.props
        void onChange(
            event.target.value === 'recent'
                ? {
                      mode: 'recent',
                      days: policy.mode === 'recent' ? policy.days : 30,
                  }
                : { mode: 'all' },
        )
    }

    /** Saved once typing is done: each save removes and fetches files */
    private saveDays = async () => {
        if (this.state.daysDraft === undefined) {
            return
        }
        const days = Math.floor(Number(this.state.daysDraft))
        if (Number.isFinite(days) && days > 0) {
            await this.props.onChange({ mode: 'recent', days })
        }
        this.setState({ daysDraft: undefined })
    }

    render() {
        const { id, label, policy, disabled } = this.props
        return (
            <>
                <label htmlFor={id}>{label}</label>
                <span>
                    <select
                        id={id}
                        value={policy.mode}
                        disabled={disabled}
                        onChange={this.changeMode}
                    >
                        <option value="all">Everything</option>
                        <option value="recent">Recent captures</option>
                    </select>
                    {policy.mode === 'recent' && (
                        <>
                            {' '}
                            <input
                                aria-label={`${label}: days to keep`}
                                type="number"
                                min="1"
                                value={this.state.daysDraft ?? policy.days}
                                disabled={disabled}
                                onChange={(event) =>
                                    this.setState({
                                        daysDraft: event.target.value,
                                    })
                                }
                                onBlur={this.saveDays}
                                onKeyDown={(event) => {
                                    if (event.key === 'Enter') {
                                        void this.saveDays()
                                    }
                                }}
                            />{' '}
                            days
                        </>
                    )}
                </span>
            </>
        )
    }
}

type State = PageVersionSettings & {
    ready: boolean
    writing: ReadonlySet<keyof PageVersionSettings>
}

export default class PageCopies extends React.Component<{}, State> {
    state: State = {
        ready: false,
        writing: new Set(),
        copyOnSave: true,
        copyOnVisit: true,
        copyWhenChanged: true,
        judgeChanges: false,
        grabInBackground: false,
        pdfRetention: DEFAULT_RETENTION,
        archiveRetention: DEFAULT_RETENTION,
    }

    private settings = createPageVersionSettings(chrome.storage.local)
    private writing = new Set<keyof PageVersionSettings>()
    private isMounted = false

    async componentDidMount() {
        this.isMounted = true
        const values = await Promise.all(
            OPTIONS.map(async ({ key, defaultValue }) => [
                key,
                (await this.settings.get(key)) ?? defaultValue,
            ]),
        )
        const retentions = await Promise.all(
            RETENTIONS.map(async ({ key }) => [
                key,
                await getRetention(this.settings, key),
            ]),
        )
        if (!this.isMounted) {
            return
        }
        this.setState({
            ready: true,
            ...Object.fromEntries(values.concat(retentions)),
        } as State)
    }

    componentWillUnmount() {
        this.isMounted = false
    }

    /** One write of a setting at a time; its control is off meanwhile */
    private save = async <Key extends keyof PageVersionSettings>(
        key: Key,
        value: PageVersionSettings[Key],
    ) => {
        if (!this.isMounted || !this.state.ready || this.writing.has(key)) {
            return
        }
        this.writing.add(key)
        this.setState({ writing: new Set(this.writing) })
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
                this.setState({ writing: new Set(this.writing) })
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
                {OPTIONS.map(({ key, label, hint }) => (
                    <CheckBoxRow key={key}>
                        <Checkbox
                            id={`page-copies-${key}`}
                            isChecked={this.state[key]}
                            isDisabled={
                                !this.state.ready || this.state.writing.has(key)
                            }
                            handleChange={() =>
                                this.save(key, !this.state[key])
                            }
                            label={label}
                            subLabel={hint}
                        />
                    </CheckBoxRow>
                ))}
                <RetentionHeading>Keep on this device</RetentionHeading>
                {RETENTIONS.map(({ key, label }) => (
                    <RetentionRow key={key}>
                        <RetentionChoice
                            id={`page-copies-${key}`}
                            label={label}
                            policy={this.state[key]}
                            disabled={
                                !this.state.ready || this.state.writing.has(key)
                            }
                            onChange={(policy) => this.save(key, policy)}
                        />
                    </RetentionRow>
                ))}
            </SettingSection>
        )
    }
}

const RetentionHeading = styled.div`
    margin-top: 20px;
    font-size: 14px;
    color: ${(props) => props.theme.colors.greyScale5};
`

const RetentionRow = styled(CheckBoxRow)`
    font-size: 14px;
    color: ${(props) => props.theme.colors.white};
    cursor: default;

    & select,
    & input {
        height: 30px;
        padding: 0 8px;
        border-radius: 5px;
        border: 1px solid ${(props) => props.theme.colors.greyScale3};
        background: ${(props) => props.theme.colors.greyScale2};
        color: ${(props) => props.theme.colors.white};
        outline: none;
    }

    & input {
        width: 70px;
    }
`
