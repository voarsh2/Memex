import { BULK_SELECT_STORAGE_KEY } from './constants'
import type { BulkEditCollection, BulkEditItem } from './types'

export async function setBulkEdit(
    data: BulkEditCollection,
    shouldRemove: boolean,
) {
    const stored = await getBulkEditItems()
    for (const [url, item] of Object.entries(data)) {
        if (shouldRemove) {
            delete stored[url]
        } else {
            stored[url] = item
        }
    }
    await chrome.storage.local.set({ [BULK_SELECT_STORAGE_KEY]: stored })
}

export async function getBulkEditItems(): Promise<BulkEditCollection> {
    const data = await chrome.storage.local.get(BULK_SELECT_STORAGE_KEY)
    const currentData: BulkEditCollection = data[BULK_SELECT_STORAGE_KEY]

    return currentData ?? {}
}

export async function clearBulkEditItems() {
    await chrome.storage.local.remove(BULK_SELECT_STORAGE_KEY)
}
