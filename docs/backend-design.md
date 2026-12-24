# Backend design (draft for review)

**Self-hosted** Supabase (Postgres) as the place your Memex data, including page
content, is synced to and read from by a web panel. Hosted Supabase is not an
option. Build step 1 is done, in [supabase/](../supabase/README.md); the rest is
not built.

## Scope of the first version

- Sign in, and sync one person's data between their devices.
- Search and read that data in a web panel.
- Keep the version of a page you annotated, so notes always point at it.
- Free for everyone.
- **Not yet:** sharing, spaces with other people, the feed.

## What exists today

| Piece                             | State                                                                                                           |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Local data                        | IndexedDB, through Dexie and Storex. Stays as it is                                                             |
| Change log (`localChangeLog`)     | Records which records changed, in the same transaction as the change                                            |
| Outbox and `CentralSyncTransport` | `src/sync/`. The transport is an interface with no implementation                                               |
| Old cloud model                   | `personalCloud*` collections and a translation layer in `vendor/worldbrain-memex-common`, written for Firestore |

Two properties of the change log drive the design:

1. It keeps **only the latest change per record**, and reads the record's value
   when it is sent.
2. So changes do **not arrive in the order things were created**. Editing a page
   moves it to the back of the queue, behind the notes that belong to it.

## Decision: store records as they are

**Recommended:** one table holding each local record unchanged, plus searchable
tables derived from it inside Postgres.

**Not recommended:** translating uploads into the `personalCloud*` shapes. The
existing translation layer expects parents to arrive first. When it receives a
note whose page it has not seen, or a list entry whose list is missing, it
returns without saving and without an error. With our change log that would
lose data silently. It also does not hold page text, which was uploaded
separately as files.

|                                    | Records as they are                       | Translate to `personalCloud*` |
| ---------------------------------- | ----------------------------------------- | ----------------------------- |
| Order of arrival                   | Does not matter                           | Must be parents first         |
| New server code                    | Small                                     | Close to 4,000 lines to port  |
| Web panel queries                  | Through derived tables                    | Direct, well structured       |
| Derived tables wrong or incomplete | Rebuild them from the records             | Data is already lost          |
| Local schema changes               | Server must cope with old and new records | Translation absorbs them      |

## Page versions

Notes should open against the page as it was when they were made. A version is a
**full archive: the page as it looked**, plus its text for search.

**Today:** one copy of a page's content is kept per URL (`docContent`, on this
device). There is no history, and a note has no link to any copy. The code that
should update that copy also writes a field its caller does not pass (the same is
true on `develop`), so it needs fixing.

### When a version is saved

- When you highlight, add a note, bookmark, or add the page to a space. Not on
  every visit.
- At most once per page load. Later notes in that load use the same version, so a
  page which keeps changing does not create one per note.
- A version's text and ID never change. Its archive is filled in once. If that
  capture failed, a later one with the same ID fills it.
- The ID comes from the page URL and a hash of the **text on the live page** at
  that moment, not of previously indexed text. Archive bytes differ on almost
  every capture (timestamps, ads), so they cannot be used to spot unchanged
  pages. The trade-off: if only images or layout changed, the earlier archive is
  reused.
- So the ID is known at once. The note is saved with `pageVersionId` straight
  away, and the archive is captured and uploaded afterwards. A failed capture
  never blocks saving a note.
- Memex's own sidebar, ribbon, tooltip and highlight markup are left out.
- For a PDF, the version is the PDF file.

Notes made before this exists have no version and keep matching against the live
page.

```sql
create table page_versions (
    id             uuid not null,     -- from page URL and text hash
    user_id        uuid not null references auth.users on delete cascade,
    page_url       text not null,     -- normalised URL
    text_hash      text not null,
    captured_at    timestamptz not null,
    text           text not null,     -- for search
    archive_path   text,              -- in Storage; null until uploaded
    archive_format text,
    archive_bytes  bigint,
    primary key (user_id, id)
);
```

### Archive format (to be settled by a small test)

It must show in the web panel, with highlights placed on it. Candidates:

| Option                                          | To check                                                             |
| ----------------------------------------------- | -------------------------------------------------------------------- |
| One self-contained HTML file (SingleFile style) | Licence of any library used                                          |
| `rrweb-snapshot`                                | How faithful the replay is, and highlight placement                  |
| `chrome.pageCapture` (MHTML)                    | Needs a new permission, and may not display inside a web page at all |

Archived pages are untrusted content: scripts are removed at capture, and the
panel shows them in a sandboxed frame which cannot run any.

## Local storage size

The server holds everything. The extension should not grow without limit, so
later it gets a setting:

| Level         | Kept on the device for each page      | Offline                              |
| ------------- | ------------------------------------- | ------------------------------------ |
| Full          | Text and search terms (as today)      | Body search works                    |
| Lite          | A shortened form, still to be defined | Partial search                       |
| Metadata only | Title, URL, dates                     | Searching page text needs the server |

Notes, highlights and lists are always kept in full.

Rules, so trimming cannot destroy data:

1. **Page text and archives never travel in `records`.** `text` is removed from
   uploaded `pages` records; content lives only in `page_versions`, `page_texts` and
   Storage.
   Otherwise a trimmed page would be uploaded over the full one.
2. **Trimming is local only.** It bypasses the change log, so it is never sent as
   an edit or a deletion.
3. **Trim only what the server has confirmed** holding: the text row, plus the
   archive if one was captured. Without a server, nothing is trimmed.
4. **Pulling brings metadata.** A pulled page is merged into the local row and
   never replaces it, or it would wipe the local text. The existing incoming-data
   code already does this and the rule carries over.
5. **`docContent` is not trimmed yet.** It holds saved HTML and PDF content for
   existing pages, and nothing uploads that. It stays until it is uploaded as an
   archive with its own format.

Before choosing what to trim, measure how much each table actually uses. Page
text, search terms and `docContent` are the likely bulk, but that is a guess.

## Page text for pages you only visited

Pages you visited but never saved, and all pages indexed before this exists, have
text and no version. Upload the latest text for each, one row per page, and never
replace text with nothing. Only this text is then safe to trim locally.

## Uploading and deleting content

- A logged change to a page also sends its text to `page_texts`, unless the local
  text is empty. The outbox cursor is acknowledged only after both succeed.
- Captured archives wait in a local upload queue, which is not change-logged, and
  are removed from it once the server confirms them.
- Deleting a page removes its `page_texts` row, its versions and their files.
  Search never returns deleted pages.

```sql
create table page_texts (
    user_id     uuid not null references auth.users on delete cascade,
    page_url    text not null,
    text        text not null,
    updated_at  timestamptz not null,
    primary key (user_id, page_url)
);
```

## Tables

The SQL below is the outline. What was built is in `supabase/migrations/`, which
differs in three ways: record keys are indexed by their hash, because a long URL
is too big for a Postgres index; a device ID belongs to one person; and clients
cannot write any table directly, only through the functions.

```sql
create table devices (
    id          uuid primary key,          -- made by the extension
    user_id     uuid not null references auth.users on delete cascade,
    name        text,
    last_seq    bigint not null default 0, -- highest change accepted
    created_at  timestamptz not null default now()
);

create table sync_state (
    user_id     uuid primary key references auth.users on delete cascade,
    version     bigint not null default 0  -- last version handed out
);

create table records (
    user_id        uuid not null references auth.users on delete cascade,
    collection     text not null,
    key            jsonb not null,          -- the sync key, see below
    data           jsonb,                   -- null once deleted
    deleted        boolean not null default false,
    version        bigint not null,         -- server order, used by pull
    device_id      uuid not null references devices,
    schema_version date not null,
    changed_at     timestamptz not null,    -- device clock, for display only
    primary key (user_id, collection, key)
);
create index on records (user_id, version);

-- Earlier text of notes, so an overwrite can be undone
create table record_history (
    user_id      uuid not null,
    collection   text not null,
    key          jsonb not null,
    data         jsonb not null,
    replaced_at  timestamptz not null default now()
);
```

Every table has row-level security: a person can only reach rows with their own
`user_id`.

There are deliberately **no foreign keys between records**, because a child can
arrive before its parent.

## Keys

Some local keys are counters which start at 1 on every device. Used as they are,
two devices would overwrite each other's records. These need a different key on
the server:

| Collection                | Local key | Sync key              |
| ------------------------- | --------- | --------------------- |
| `pageMetadata`            | counter   | page URL              |
| `pageEntities`            | counter   | page URL, order, name |
| `locators`                | counter   | page URL, location    |
| `annotationPrivacyLevels` | counter   | annotation URL        |
| `customListTrees`         | counter   | list ID               |
| `followedListEntry`       | counter   | not synced (sharing)  |

When pulling, the extension finds the local record by sync key and keeps its own
local ID.

Others are safe enough: pages and bookmarks use the URL, notes use the page URL
plus a timestamp. Lists use the creation time in milliseconds, so a clash is
possible but very unlikely.

Page keys depend on URL normalisation. Changing the normaliser later would split
one page into two records.

## What gets synced

Start from `CLOUD_SYNCED_COLLECTIONS`, with these changes:

- **Add** `pageListEntryDescriptions`: it is text you wrote, and is not on the
  list today.
- **Drop** `followedList` and `followedListEntry` until sharing exists.
- **Filter** `settings` to a named list of keys. It can hold secrets, such as a
  Readwise API key.

Before upload, each record is cleaned: search index fields (`terms`,
`titleTerms`, `urlTerms`, `_body_terms`, `_comment_terms`) and screenshots are
removed, as is page text (see above), and dates become strings.

Not synced: site icons, page archives, old social tables, internal queues.

## Sync protocol

Two database functions, called through Supabase.

**Push** `(device, changes[])`, in one transaction:

1. Lock the person's `sync_state` row, so versions are handed out in the order
   they become visible. Without this, a pull can skip a slow transaction.
2. Ignore changes whose sequence is at or below the device's `last_seq`. A
   repeated push then does nothing, even if another device wrote in between.
3. Upsert each record with the next version. Copy a note's old data to
   `record_history` first.
4. Save `last_seq`.

**Pull** `(cursor, limit)`: records with `version > cursor`, oldest first.

A device pushes before it pulls. A pulled record is skipped if the device has its
own unsent change for it.

**Conflicts:** the last change to reach the server wins, which is what the
original sync did: it overwrote the note without comparing edit times. The one
addition is that `record_history` keeps the replaced text. Deletions are kept as
markers, so other devices learn of them.

## Work needed in the extension

1. **Do not re-log pulled changes.** The log sits below Storex, so applying a
   pull would queue it for upload again, for ever.
2. **Upload what already exists.** Add one log entry for every existing record,
   once. The normal push then sends them.
3. **New device ID if the database is recreated**, since sequence numbers start
   again.
4. **Rebuild local search terms** for pulled notes, and for pages once their
   text is fetched.
5. **Check the existing incoming-data path** before reusing it: it tries to
   re-upload images in pulled notes.

## Search for the web panel

`pages` and `notes` tables are filled from `records` by triggers, and page text
from `page_texts` and `page_versions`, each with a full-text index. Postgres full-text search does not split Chinese into words, so
it needs an extension such as PGroonga. Confirm your self-hosted Postgres image
includes it, and test it with Chinese text before building on it.

## Pictures in notes

They are inside the note as data URLs, so they sync with no extra work, at the
cost of large records. Moving them to Supabase Storage can come later, keeping a
local copy.

## Build order

1. A self-hosted Supabase running locally, then the schema, row-level security and
   the two functions, with database tests: two users cannot see each other; a
   repeated push changes nothing.
2. Sign-in and push from the extension, including the first upload of records
   and page text.
3. Page versions: a short test to pick the archive format, then capture, link
   notes to versions and upload. Doing this early means fewer notes without one.
4. Pull, tested with two browser profiles.
5. Derived tables and search.
6. Web panel, including showing archived pages.
7. Local storage levels and trimming.
