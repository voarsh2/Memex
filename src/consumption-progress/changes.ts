// Progress changes in the background, from this browser or by sync, and is
// shown in pages which only read it. Storage is what they all hear from
const KEY = 'consumptionProgress.changed'

export const announceProgressChange = (
    storage: Pick<typeof chrome.storage.local, 'set'>,
    resourceKeys: string[],
) =>
    // The time, so that the same keys again still count as a change
    storage.set({ [KEY]: { resourceKeys, at: Date.now() + Math.random() } })

/** Returns what stops the listening */
export function onProgressChange(
    listener: (resourceKeys: string[]) => void,
): () => void {
    const onChanged = (
        changes: { [key: string]: chrome.storage.StorageChange },
        area: string,
    ) => {
        const change = area === 'local' ? changes[KEY] : undefined
        if (change?.newValue) {
            listener(
                (change.newValue as { resourceKeys: string[] }).resourceKeys,
            )
        }
    }
    chrome.storage.onChanged.addListener(onChanged)
    return () => chrome.storage.onChanged.removeListener(onChanged)
}
