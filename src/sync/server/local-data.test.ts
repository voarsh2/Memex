import {
    hasLocalAccountData,
    type LocalAccountDataDependencies,
} from './local-data'

function storage(
    counts: Record<string, number>,
): LocalAccountDataDependencies['storage'] {
    return {
        registry: {
            collections: Object.fromEntries(
                Object.keys(counts).map((name) => [name, {}]),
            ),
        },
        collection: (name: string) => ({
            countObjects: async () => counts[name] ?? 0,
        }),
    }
}

describe('hasLocalAccountData', () => {
    it('checks the shared sync manifest', async () => {
        await expect(
            hasLocalAccountData({
                storage: storage({ bookmarks: 1 }),
                persistentStorage: storage({}),
                getPendingActions: () => 0,
            }),
        ).resolves.toBe(true)
    })

    it('checks persistent page data and queued actions', async () => {
        await expect(
            hasLocalAccountData({
                storage: storage({}),
                persistentStorage: storage({ pageVersions: 1 }),
                getPendingActions: () => 0,
            }),
        ).resolves.toBe(true)
        await expect(
            hasLocalAccountData({
                storage: storage({}),
                persistentStorage: storage({}),
                getPendingActions: () => 1,
            }),
        ).resolves.toBe(true)
    })

    it('does not treat unrelated collections as account data', async () => {
        await expect(
            hasLocalAccountData({
                storage: storage({ unrelated: 1 }),
                persistentStorage: storage({}),
                getPendingActions: () => 0,
            }),
        ).resolves.toBe(false)
    })
})
