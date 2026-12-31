import { BrowserSettingsStore, type SettingStore } from 'src/util/settings'
import type { RetentionPolicy, PageVersionSettings } from './types'

const DAY = 24 * 60 * 60 * 1000

export const DEFAULT_RETENTION: RetentionPolicy = { mode: 'all' }

function normalizeRetention(
    policy: RetentionPolicy | null | undefined,
): RetentionPolicy {
    return policy?.mode === 'recent' && policy.days > 0
        ? policy
        : DEFAULT_RETENTION
}

export async function getRetention(
    settings: SettingStore<PageVersionSettings>,
    key: 'pdfRetention' | 'archiveRetention',
): Promise<RetentionPolicy> {
    // The two were one setting, whose choice each starts from
    return normalizeRetention(
        (await settings.get(key)) ?? (await settings.get('binaryRetention')),
    )
}

/** Captures before this are not kept here. Undefined keeps everything */
export function retentionCutoff(
    policy: RetentionPolicy | null | undefined,
    now = Date.now(),
): Date | undefined {
    const kept = normalizeRetention(policy)
    return kept.mode === 'recent' ? new Date(now - kept.days * DAY) : undefined
}

export const createPageVersionSettings = (storageArea: any) =>
    new BrowserSettingsStore<PageVersionSettings>(storageArea, {
        prefix: 'pageVersions.',
    })
