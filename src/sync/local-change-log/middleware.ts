import type Dexie from 'dexie'
import type {
    DBCore,
    DBCoreTable,
    DBCoreTransaction,
    DBCoreMutateRequest,
} from 'dexie'
import { CHANGE_LOG_TABLE } from './storage'

export interface ChangeLogRow {
    id?: number
    collection: string
    key: any
    operation: 'put' | 'delete'
    changedWhen: number
}

/**
 * Records which records changed, in the same IndexedDB transaction as the
 * change itself: either both are committed or neither is.
 *
 * Only the latest change per record is kept, which bounds the log to the
 * number of records ever touched. Each rewrite gets a new, higher `id`, so a
 * consumer whose cursor is past the old entry still sees the new one.
 */
export function addChangeLogMiddleware(
    dexie: Dexie,
    options: {
        trackedCollections: Iterable<string>
        now?: () => number
    },
) {
    const tracked = new Set(options.trackedCollections)
    const now = options.now ?? Date.now

    async function record(
        log: DBCoreTable,
        trans: DBCoreTransaction,
        collection: string,
        keys: any[],
        operation: ChangeLogRow['operation'],
    ) {
        for (const key of keys) {
            const previous = await log.query({
                trans,
                values: false,
                query: {
                    index: log.schema.getIndexByKeyPath(['collection', 'key']),
                    range: {
                        type: 1, // DBCoreRangeType.Equal
                        lower: [collection, key],
                        upper: [collection, key],
                    },
                },
            })
            if (previous.result.length) {
                await log.mutate({
                    type: 'delete',
                    trans,
                    keys: previous.result,
                })
            }
            await log.mutate({
                type: 'add',
                trans,
                values: [
                    { collection, key, operation, changedWhen: now() },
                ],
            })
        }
    }

    dexie.use({
        stack: 'dbcore',
        name: 'memex-local-change-log',
        create: (down: DBCore): DBCore => ({
            ...down,
            transaction: (stores, mode, transOptions) =>
                down.transaction(
                    mode === 'readwrite' &&
                        stores.some((store) => tracked.has(store))
                        ? [...new Set([...stores, CHANGE_LOG_TABLE])]
                        : stores,
                    mode,
                    transOptions,
                ),
            table(name) {
                const table = down.table(name)
                if (!tracked.has(name)) {
                    return table
                }

                return {
                    ...table,
                    mutate: async (request: DBCoreMutateRequest) => {
                        const log = down.table(CHANGE_LOG_TABLE)
                        const { trans } = request

                        if (request.type === 'delete') {
                            const response = await table.mutate(request)
                            const keys = request.keys.filter(
                                (_, i) => !response.failures[i],
                            )
                            await record(log, trans, name, keys, 'delete')
                            return response
                        }

                        if (request.type === 'deleteRange') {
                            // The keys are gone once the range is deleted
                            const { result } = await table.query({
                                trans,
                                values: false,
                                query: {
                                    index: table.schema.primaryKey,
                                    range: request.range,
                                },
                            })
                            const response = await table.mutate(request)
                            await record(log, trans, name, result, 'delete')
                            return response
                        }

                        const response = await table.mutate({
                            ...request,
                            wantResults: true,
                        })
                        const { extractKey, outbound } = table.schema.primaryKey
                        const keys = request.values
                            .map((value, i) => {
                                if (response.failures[i]) {
                                    return undefined
                                }
                                return (
                                    response.results?.[i] ??
                                    (outbound
                                        ? request.keys?.[i]
                                        : extractKey!(value))
                                )
                            })
                            .filter((key) => key !== undefined)
                        await record(log, trans, name, keys, 'put')
                        return response
                    },
                }
            },
        }),
    })
}
