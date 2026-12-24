# Central sync seam

The extension now has one narrow boundary for future central synchronization:

```text
Storex/Dexie data changes
        ↓
SyncLoggingMiddleware
        ↓
MemexExtClientSyncLogStorage
        ↓
StorexCentralSyncLocalOutbox
        ↓
CentralSyncTransport (future Supabase/Postgres adapter)
```

## What is implemented

`src/sync/central-sync.ts` defines:

- the change shape derived from the existing Storex client sync log;
- opaque cursor types;
- device identity passed to a central service;
- central transport operations for device registration, push, and pull;
- explicit runtime capabilities;
- an adapter that reads and acknowledges the existing durable local outbox.

The local runtime exposes `durableLocalOutbox: true` and
`centralTransport: false`. It does not create a fake server, generate HTTP
routes, or claim that local persistence is cross-device synchronization.

## What is intentionally not implemented

There is no Supabase client, Postgres schema, HTTP endpoint, auth flow, cursor
policy, conflict policy, or server-side idempotency implementation yet. Those
belong in the future `CentralSyncTransport` implementation and its server
contract, not in the Storex/Dexie persistence layer.

The first central implementation should consume this seam and explicitly
define:

- device/account authorization;
- durable server-side change identity and idempotency;
- upload acknowledgement semantics;
- pull cursor ordering and retention;
- deletion/tombstone handling;
- conflict/reconciliation policy;
- selective versus full-data synchronization.
