import type { SyncedSettings } from './types'

export const SYNCED_SETTING_KEYS: {
    [Key in keyof SyncedSettings]: string
} = {
    ReadwiseAPIKey: 'readwise.apiKey',
    ReadwiseOnlyHighlights: 'readwise.onlyHighlightsSetting',
    highlightColorSettings: 'highlightColors.highlightColors',
}
