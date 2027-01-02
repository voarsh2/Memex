import StorageManager from '@worldbrain/storex/ts'
import {
    StorageModule,
    StorageModuleConfig,
} from '@worldbrain/storex-pattern-modules/ts'
import type { AnyConsumptionProgress, ConsumptionSession, ReadingConsumptionProgress, VideoConsumptionProgress } from '../types'
import { CONSUMPTION_PROGRESS_COLLECTION, READING_CONSUMPTION_PROGRESS_COLLECTION, CONSUMPTION_SESSION_COLLECTION } from '@worldbrain/memex-common/ts/consumption-progress/constants'
import { completionToKeep, finishedSession, inSession, startAgain } from '@worldbrain/memex-common/ts/consumption-progress/sessions'
import { progressResourceKeyForUrl } from '@worldbrain/memex-common/ts/consumption-progress/filter'
import { normalizeUrl } from '@worldbrain/memex-common/ts/url-utils/normalize'
import { mergeReadingProgress, mergeVideoProgress, readingResourceKey } from '@worldbrain/memex-common/ts/consumption-progress/progress'

export default class ConsumptionProgressStorage extends StorageModule {
    // These are typed, synced snapshots with additive schema upgrades, separate
    // from visits, saved content and annotations. Clear deletes only the snapshot.
    // What was finished is kept row by row, so that syncing cannot count twice
    getConfig = (): StorageModuleConfig => ({
        collections: {
            [CONSUMPTION_PROGRESS_COLLECTION]: {
                version: new Date('2026-12-31'),
                fields: {
                    resourceKey: { type: 'string' },
                    kind: { type: 'string' },
                    positionSeconds: { type: 'float' },
                    furthestSeconds: { type: 'float' },
                    durationSeconds: { type: 'float', optional: true },
                    completed: { type: 'boolean' },
                    updatedAt: { type: 'timestamp' },
                    sessionId: { type: 'string', optional: true },
                    sessionStartedAt: { type: 'timestamp', optional: true },
                    sessionDeviceId: { type: 'string', optional: true },
                    restarted: { type: 'boolean', optional: true },
                },
                indices: [{ field: 'resourceKey', pk: true }],
            },
            [READING_CONSUMPTION_PROGRESS_COLLECTION]: {
                version: new Date('2027-01-01'),
                fields: {
                    resourceKey: { type: 'string' },
                    kind: { type: 'string' },
                    sourceUrl: { type: 'string' },
                    positionRatio: { type: 'float' },
                    furthestRatio: { type: 'float' },
                    completed: { type: 'boolean' },
                    updatedAt: { type: 'timestamp' },
                    pageNumber: { type: 'int', optional: true },
                    pageCount: { type: 'int', optional: true },
                    sessionId: { type: 'string', optional: true },
                    sessionStartedAt: { type: 'timestamp', optional: true },
                    sessionDeviceId: { type: 'string', optional: true },
                    restarted: { type: 'boolean', optional: true },
                },
                indices: [{ field: 'resourceKey', pk: true }],
            },
            [CONSUMPTION_SESSION_COLLECTION]: {
                // After the reading snapshot's, and never in the future: storex
                // leaves out what is dated later than now
                version: new Date('2027-01-01T12:00:00Z'),
                fields: {
                    id: { type: 'string' },
                    resourceKey: { type: 'string' },
                    kind: { type: 'string' },
                    startedAt: { type: 'timestamp', optional: true },
                    finishedAt: { type: 'timestamp', optional: true },
                    deviceId: { type: 'string', optional: true },
                },
                indices: [
                    { field: 'id', pk: true },
                    { field: 'resourceKey' },
                ],
            },
        },
        operations: {
            findSession: {
                operation: 'findObject',
                collection: CONSUMPTION_SESSION_COLLECTION,
                args: { id: '$id:string' },
            },
            createSession: {
                operation: 'createObject',
                collection: CONSUMPTION_SESSION_COLLECTION,
            },
            listSessions: {
                operation: 'findObjects',
                collection: CONSUMPTION_SESSION_COLLECTION,
            },
            findSessionsOf: {
                operation: 'findObjects',
                collection: CONSUMPTION_SESSION_COLLECTION,
                args: { resourceKey: { $in: '$resourceKeys:array:string' } },
            },
            findVideosOf: {
                operation: 'findObjects',
                collection: CONSUMPTION_PROGRESS_COLLECTION,
                args: { resourceKey: { $in: '$resourceKeys:array:string' } },
            },
            deleteSessions: {
                operation: 'deleteObjects',
                collection: CONSUMPTION_SESSION_COLLECTION,
                args: { resourceKey: '$resourceKey:string' },
            },
            findVideo: {
                operation: 'findObject',
                collection: CONSUMPTION_PROGRESS_COLLECTION,
                args: { resourceKey: '$resourceKey:string' },
            },
            createVideo: {
                operation: 'createObject',
                collection: CONSUMPTION_PROGRESS_COLLECTION,
            },
            updateVideo: {
                operation: 'updateObject',
                collection: CONSUMPTION_PROGRESS_COLLECTION,
                args: [
                    { resourceKey: '$resourceKey:string' },
                    {
                        kind: '$kind:string',
                        positionSeconds: '$positionSeconds:float',
                        furthestSeconds: '$furthestSeconds:float',
                        durationSeconds: '$durationSeconds:float',
                        completed: '$completed:boolean',
                        updatedAt: '$updatedAt:timestamp',
                        sessionId: '$sessionId:string',
                        sessionStartedAt: '$sessionStartedAt:timestamp',
                        sessionDeviceId: '$sessionDeviceId:string',
                        restarted: '$restarted:boolean',
                    },
                ],
            },
            deleteVideo: {
                operation: 'deleteObject',
                collection: CONSUMPTION_PROGRESS_COLLECTION,
                args: { resourceKey: '$resourceKey:string' },
            },
            findReading: {
                operation: 'findObject',
                collection: READING_CONSUMPTION_PROGRESS_COLLECTION,
                args: { resourceKey: '$resourceKey:string' },
            },
            createReading: { operation: 'createObject', collection: READING_CONSUMPTION_PROGRESS_COLLECTION },
            updateReading: {
                operation: 'updateObject', collection: READING_CONSUMPTION_PROGRESS_COLLECTION,
                args: [
                    { resourceKey: '$resourceKey:string' },
                    { kind: '$kind:string', sourceUrl: '$sourceUrl:string', positionRatio: '$positionRatio:float', furthestRatio: '$furthestRatio:float', completed: '$completed:boolean', updatedAt: '$updatedAt:timestamp', pageNumber: '$pageNumber:int', pageCount: '$pageCount:int', sessionId: '$sessionId:string', sessionStartedAt: '$sessionStartedAt:timestamp', sessionDeviceId: '$sessionDeviceId:string', restarted: '$restarted:boolean' },
                ],
            },
            listVideo: { operation: 'findObjects', collection: CONSUMPTION_PROGRESS_COLLECTION },
            listReading: { operation: 'findObjects', collection: READING_CONSUMPTION_PROGRESS_COLLECTION },
            deleteReading: {
                operation: 'deleteObject',
                collection: READING_CONSUMPTION_PROGRESS_COLLECTION,
                args: { resourceKey: '$resourceKey:string' },
            },
        },
    })

    private getDeviceId: () => Promise<string | null>

    constructor(options: {
        storageManager: StorageManager
        getDeviceId?: () => Promise<string | null>
    }) {
        super(options)
        this.getDeviceId = options.getDeviceId ?? (async () => null)
    }

    getVideo = async ({ resourceKey }: { resourceKey: string }) =>
        (await this.operation('findVideo', { resourceKey })) ??
        null

    setVideo = async (input: VideoConsumptionProgress): Promise<void> => {
        const previous = await this.getVideo({
            resourceKey: input.resourceKey,
        })
        const next = inSession(
            previous,
            mergeVideoProgress(previous, input),
            await this.getDeviceId(),
        )
        if (previous) {
            await this.operation('updateVideo', { ...UNSET, ...next })
        } else {
            await this.operation('createVideo', next)
        }
        await this.addSession(finishedSession(previous, next))
    }

    delete = async ({ resourceKey }: { resourceKey: string }): Promise<void> => {
        await this.operation('deleteVideo', { resourceKey })
        await this.operation('deleteSessions', { resourceKey })
    }

    getReading = async (resourceKey: string): Promise<ReadingConsumptionProgress | null> =>
        (await this.operation('findReading', { resourceKey })) ?? null

    saveReading = async (input: ReadingConsumptionProgress): Promise<void> => {
        const previous = await this.getReading(input.resourceKey)
        const next = inSession(
            previous,
            mergeReadingProgress(previous, input),
            await this.getDeviceId(),
        )
        if (previous) await this.operation('updateReading', { pageNumber: null, pageCount: null, ...UNSET, ...next })
        else await this.operation('createReading', next)
        await this.addSession(finishedSession(previous, next))
    }

    deleteReading = async ({ resourceKey }: { resourceKey: string }): Promise<void> => {
        await this.operation('deleteReading', { resourceKey })
        await this.operation('deleteSessions', { resourceKey })
    }

    /**
     * A deleted page takes its progress and history with it. Returns what
     * they were kept under
     */
    removeForPage = async (pageUrl: string): Promise<string[]> => {
        const page = normalizeUrl(pageUrl)
        const keys = new Set([
            progressResourceKeyForUrl(pageUrl),
            readingResourceKey(pageUrl),
        ])
        const reading: ReadingConsumptionProgress[] = []
        // A PDF's progress can be kept under its fingerprint, not its address
        for (const row of await this.operation('listReading', {})) {
            if (
                keys.has(row.resourceKey) ||
                normalizeUrl(row.sourceUrl) === page
            ) {
                keys.add(row.resourceKey)
                reading.push(row)
            }
        }
        // This runs for every deleted page, so only what is there is deleted:
        // each delete goes through sync's change tracking
        const of = { resourceKeys: [...keys] }
        const videos = [...keys].some((key) => key.startsWith('youtube:'))
            ? await this.operation('findVideosOf', of)
            : []
        const sessions = await this.operation('findSessionsOf', of)
        for (const { resourceKey } of videos) {
            await this.operation('deleteVideo', { resourceKey })
        }
        for (const { resourceKey } of reading) {
            await this.operation('deleteReading', { resourceKey })
        }
        const withSessions = new Set<string>(
            sessions.map((session) => session.resourceKey),
        )
        for (const resourceKey of withSessions) {
            await this.operation('deleteSessions', { resourceKey })
        }
        return [
            ...new Set([
                ...videos.map((video) => video.resourceKey),
                ...reading.map((row) => row.resourceKey),
                ...withSessions,
            ]),
        ]
    }

    /** Read or watch again, from the start */
    restart = async ({ resourceKey }: { resourceKey: string }): Promise<void> => {
        const video = resourceKey.startsWith('youtube:')
        const current: AnyConsumptionProgress | null = video
            ? await this.getVideo({ resourceKey })
            : await this.getReading(resourceKey)
        if (!current) {
            return
        }
        await this.addSession(completionToKeep(current))
        const next = startAgain(current, await this.getDeviceId(), Date.now())
        await this.operation(video ? 'updateVideo' : 'updateReading', {
            pageNumber: null,
            pageCount: null,
            ...next,
        })
    }

    private async addSession(session: ConsumptionSession | null) {
        if (!session) {
            return
        }
        // One already noted without its finish time stays as it was
        if (!(await this.operation('findSession', { id: session.id }))) {
            await this.operation('createSession', session)
        }
    }

    listSessions = async (): Promise<ConsumptionSession[]> =>
        this.operation('listSessions', {})

    list = async (): Promise<AnyConsumptionProgress[]> => [
        ...(await this.operation('listVideo', {})),
        ...(await this.operation('listReading', {})),
    ]
}

/** Updates name every field, so those a snapshot lacks are given as unset */
const UNSET = {
    sessionId: null,
    sessionStartedAt: null,
    sessionDeviceId: null,
    restarted: null,
}
