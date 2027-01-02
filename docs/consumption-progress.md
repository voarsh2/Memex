# Consumption progress: current contract and remaining work

This is personal continuation state shared by web, extension and device sync.
It is separate from saved content, annotations, comments and navigation visits.
Continue selects a progress filter in ordinary saved-item results; it is not a
new saved collection. Clearing progress must preserve the saved item and notes.

## Implemented model

- Video snapshots: current/furthest seconds, optional duration, completion and
  last-write time, keyed by the shared YouTube resource identity.
- HTML reading snapshots: current/furthest scroll ratio, sticky end-reached
  completion and last-write time, keyed by the normalized page identity.
- Explicit typed collections, Storex schema versions, RPC and existing
  authenticated backend/device-sync infrastructure. No separate authenticated
  web local-storage history.
- PDFs in the Memex reader (extension and web) are reading snapshots too, with
  the page in view and the page count. They are keyed by the PDF's fingerprint
  address (`memex.cloud/ct/<fingerprint>.pdf`, an identifier which is never
  requested), so a copy saved from the web and one saved by the extension share
  progress. Reaching the end completes a PDF only if it was already being read
  near the end: a jump to the last page does not.
- Deliberate visible scrolling followed by a dwell records a position.
  Mounting a page or restoring its position does not itself count as reading.
- Reading completion stays set when revisiting earlier paragraphs. Current
  position can move, but that does not create a new reading cycle.
- Resume opens the existing saved reader with explicit restore intent; ordinary
  Annotate opens the reader without HTML auto-restore. Video history cues a
  position but playback still requires Play.
- Resume in the extension's results opens the item the way opening it does (a
  PDF in the Memex reader, from its web or stored copy) and goes to the saved
  place with no further click. A plain open only shows the Resume control. A
  video opens on YouTube at the saved time.

The extension's open displays (result cards and their players, the on-page
control, the PDF and saved readers) take up progress as it changes, whether
saved in another tab or brought in by sync. Whether an item belongs in a
progress-filtered list is only worked out when the list is loaded. The web
reader and Space lists re-read as changes reach the server.

Watching a saved video on youtube.com records it too, with a Resume control on
the page. A position under 30 seconds does not replace a further one, as
YouTube starts playing on arrival.

## Sessions and counts

Finishing is sticky: rewinding or scrolling back does not undo it. "Read again"
and "Watch again" start a new session from the beginning; nothing else does, and
Clear progress forgets the history too. Each finished session is one row in
`consumptionSessions` (ID, start, finish, device), so counts are of rows and
syncing one twice cannot add to them. A completion from before sessions were
kept counts once, with no start or finish time. Time spent and which parts were
skipped are not recorded.

Deleting a saved page removes its progress and history, here and by sync.

Only the count is shown so far; start and finish times and the device are kept
because they cannot be filled in later. Known gaps:

- A deletion leaves a marker on the server, with its key, until every device
  has synced it (`sync_acknowledge`). One unused for 90 days is not waited for,
  and keeps its own copies of what was deleted meanwhile.
- There is no switch to turn history off.

These are implementation contracts, not a claim that every surface and browser
case has passed acceptance. See `browser-testing.md` and the generated smoke logs
for actual runtime evidence.

## Open semantics and storage work

### Rereading, replaying and counts — not implemented

There are no consumption-session records, read/play counts, historical
completion timestamps, or explicit Read/watch again action.

Decide what starts/ends a session and how simultaneous devices deduplicate one
before adding counters. Navigation visits and progress writes are not counts of
reads or plays. Existing visits remain navigation events; do not duplicate them.
Video completion currently follows the incoming playback snapshot, unlike sticky
HTML completion; replay/completion-history behaviour still needs a decision.

Clear currently forgets a continuation snapshot. It is not an archival session
boundary or a reread command. Any future session model needs explicit typed
storage, schema upgrades, shared merge rules and clear/delete semantics.

Owners: shared `types.ts` and `progress.ts`, extension `background/storage.ts`,
web consumption service, and the existing device-sync record protocol.

### Last read/watched time — not implemented as a session fact

`updatedAt` means **last progress saved**. A tooltip may accurately describe that
fact, but must not label it an exact read/play start, finish or session time.
Session timestamps require the session semantics above.

### Known lifecycle and sync boundaries

- On-page tracking applies to saved HTTP(S) HTML pages and to PDFs in the
  Memex reader, not YouTube, iframes, the browser's own PDF viewer or its reader
  pages. A new incomplete item has no Resume control until a position exists.
- Same-resource fragments are not a different article. When a single-page app
  moves to another one, tracking starts over for it at the next scroll or key.
- Arbitrary nested page scroll containers are not generally supported.
- Local video tracker discard drains an in-flight write before clearing and
  invalidates queued writes. This does not make clear atomic against writes
  arriving concurrently from another device. Stronger guarantees require a
  shared deletion/session-generation protocol, not a UI-only flag.
- Sequential cross-device round trips do not prove concurrent/offline conflict
  behaviour. Verify that protocol separately before promising that all competing
  progress writes preserve completion/furthest position.
- The shared merge rules replace numbers which are not finite before storing.

Search for `TODO(consumption-` to find the owning-code follow-ups.
