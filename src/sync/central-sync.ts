/**
 * The boundary between the extension's durable change log and a central
 * transport. It prescribes no HTTP routes, database schema or server.
 */
export interface CentralSyncChange {
    /** Position in this device's log. (deviceId, sequence) identifies a change. */
    sequence: number
    collection: string
    /** The record's primary key in the local collection */
    key: unknown
    operation: 'put' | 'delete'
    /** The full record, for `put` */
    value?: unknown
    changedWhen: number
}

export interface CentralSyncCursor {
    /**
     * Opaque to the extension. The central service owns its cursor semantics.
     * A local-only runtime does not need to manufacture one.
     */
    value: string
}

export interface CentralSyncDevice {
    deviceId: string
    accountId: string
    product: 'extension'
}

export interface CentralSyncCapabilities {
    /** The local Storex/Dexie outbox is available. */
    durableLocalOutbox: true
    /** A central transport is available for this runtime. */
    centralTransport: boolean
    /** The runtime can register this device with a central service. */
    deviceRegistration: boolean
}

export interface CentralSyncPushRequest {
    device: CentralSyncDevice
    changes: readonly CentralSyncChange[]
    cursor?: CentralSyncCursor
}

export interface CentralSyncPushResult {
    acceptedChangeIds: readonly string[]
    nextCursor?: CentralSyncCursor
}

export interface CentralSyncPullRequest {
    device: CentralSyncDevice
    cursor?: CentralSyncCursor
    limit: number
}

export interface CentralSyncPullResult {
    changes: readonly CentralSyncChange[]
    nextCursor?: CentralSyncCursor
    hasMore: boolean
}

/**
 * The only central-service contract the extension needs to know about.
 *
 * This is intentionally an interface rather than an implementation. The
 * future Supabase/Postgres adapter will implement it; local mode must not
 * pretend that a central service exists.
 */
export interface CentralSyncTransport {
    readonly capabilities: Pick<
        CentralSyncCapabilities,
        'centralTransport' | 'deviceRegistration'
    >

    registerDevice(device: CentralSyncDevice): Promise<void>
    push(request: CentralSyncPushRequest): Promise<CentralSyncPushResult>
    pull(request: CentralSyncPullRequest): Promise<CentralSyncPullResult>
}

/**
 * Local mode exposes the durable outbox but no remote transport. Keeping this
 * a separate capability stops callers treating local persistence as sync.
 */
export interface CentralSyncLocalOutbox {
    readonly capabilities: Pick<CentralSyncCapabilities, 'durableLocalOutbox'>
    getCursor(consumer: string): Promise<number>
    getChanges(
        consumer: string,
        limit: number,
    ): Promise<{
        changes: CentralSyncChange[]
        cursor: number
        hasMore: boolean
    }>
    acknowledge(consumer: string, cursor: number): Promise<void>
}

export interface CentralSyncRuntime {
    readonly mode: 'local' | 'central'
    readonly capabilities: CentralSyncCapabilities
    readonly outbox: CentralSyncLocalOutbox
    readonly transport?: CentralSyncTransport
}

export function createLocalCentralSyncRuntime(
    outbox: CentralSyncLocalOutbox,
): CentralSyncRuntime {
    return {
        mode: 'local',
        capabilities: {
            durableLocalOutbox: true,
            centralTransport: false,
            deviceRegistration: false,
        },
        outbox,
    }
}
