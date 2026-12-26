import { BrowserSettingsStore } from 'src/util/settings'
import type { PageVersionSettings } from './types'

export const createPageVersionSettings = (storageArea: any) =>
    new BrowserSettingsStore<PageVersionSettings>(storageArea, {
        prefix: 'pageVersions.',
    })
