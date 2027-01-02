import { ServerSearchService } from './search'

describe('ServerSearchService consumption filtering', () => {
    it('filters all matching entries before pagination while retaining search/date constraints', async () => {
        const entries = [
            { id: 'done', normalizedUrl: 'https://example.com/done', originalUrl: 'https://example.com/done', when: 30 },
            { id: 'active', normalizedUrl: 'https://example.com/active', originalUrl: 'https://example.com/active', when: 20 },
            { id: 'later', normalizedUrl: 'https://example.com/later', originalUrl: 'https://example.com/later', when: 10 },
        ]
        const library = {
            spaceForSharedList: jest.fn(async () => null),
            search: jest.fn(async (_space: string, filters: any) =>
                entries.filter(item =>
                    item.when >= filters.from && item.originalUrl.includes(filters.query),
                ),
            ),
            titled: jest.fn(async (items: typeof entries) => items),
        }
        const service = new ServerSearchService(
            library as any,
            { getCurrentUserReference: () => ({ id: 'user' }) } as any,
            async () => [
                {
                    kind: 'reading',
                    resourceKey: 'page:https://example.com/done',
                    sourceUrl: 'https://example.com/done',
                    positionRatio: 1,
                    furthestRatio: 1,
                    completed: true,
                    updatedAt: 1,
                },
                {
                    kind: 'reading',
                    resourceKey: 'page:https://example.com/active',
                    sourceUrl: 'https://example.com/active',
                    positionRatio: 0.4,
                    furthestRatio: 0.5,
                    completed: false,
                    updatedAt: 1,
                },
            ],
        )

        const result = await service.searchListEntries({
            query: 'example.com',
            sharedListIds: ['all-saved-pages'],
            fromTimestamp: 10,
            consumptionFilter: 'in-progress',
            page: 1,
            pageSize: 1,
        })

        expect(result.sharedListEntries).toHaveLength(1)
        expect(result.sharedListEntries[0].normalizedUrl).toBe(
            'https://example.com/active',
        )
        expect(library.titled).toHaveBeenCalledWith([entries[1]])
    })

    it('resolves a remote Space route ID to its local indexed Space before searching', async () => {
        const entry = {
            id: 'saved',
            normalizedUrl: 'https://example.com/saved',
            originalUrl: 'https://example.com/saved',
            when: 10,
        }
        const library = {
            spaceForSharedList: jest.fn(async (id: string) =>
                id === 'remote-space' ? 'space-42' : null,
            ),
            search: jest.fn(async () => [entry]),
            titled: jest.fn(async (items: typeof entry[]) => items),
        }
        const service = new ServerSearchService(
            library as any,
            { getCurrentUserReference: () => ({ id: 'user' }) } as any,
            async () => [],
        )

        const result = await service.searchListEntries({
            query: '',
            sharedListIds: ['remote-space'],
            page: 1,
            pageSize: 20,
        })

        expect(library.search).toHaveBeenCalledWith('space-42', {
            query: '',
            from: undefined,
            to: undefined,
            contentType: undefined,
        })
        expect(result.sharedListEntries[0].sharedList).toBe('remote-space')
    })
})
