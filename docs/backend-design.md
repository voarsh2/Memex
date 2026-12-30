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

| Piece                                      | State                                                                                                     |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| Local data                                 | IndexedDB, through Dexie and Storex. Stays as it is                                                       |
| Sync engine (`PersonalCloudBackground`)    | Captures changes, queues and retries them, applies downloads, counts what is pending                      |
| Backend interface (`PersonalCloudBackend`) | What the engine talks to. Ours is `src/sync/server/backend.ts`                                            |
| Sign-in (`AuthService`)                    | What the sign-in and account screens use. Ours is `vendor/worldbrain-memex-common/ts/sync-server/auth.ts` |
| Old cloud model                            | `personalCloud*` collections and a translation layer, written for Firestore                               |

**Reuse the engine and add to it only where a plain server needs it.** Two
things follow from how it works:

1. A change is queued just **after** it is saved, not in the same transaction. A
   background worker killed in between loses that change. This is how Memex has
   always worked.
2. Space tree moves and deletions write straight to the database and are sent as
   tree operations. For a server which only stores records, the engine also sends
   the records they changed.

## Decision: store records as they are

**Recommended:** one table holding each local record unchanged, plus searchable
tables derived from it inside Postgres.

**Not recommended:** translating uploads into the `personalCloud*` shapes. The
existing translation layer expects parents to arrive first. When it receives a
note whose page it has not seen, or a list entry whose list is missing, it
returns without saving and without an error. A first upload, which sends one
collection after another, could then lose data silently. It also does not hold page text, which was uploaded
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

Besides versions, the extension still keeps the latest content of each page
(`docContent`, on this device), as before.

### When a version is saved

- When you highlight, add a note, bookmark, or add the page to a space.
- When you visit a saved page which has no copy. If its newest copy is more than a
  week old, another is taken on a visit. Both can be turned off in Settings.
- When you ask for one ("save a new copy").
- A highlight or note reuses a copy whose text already holds the highlighted words
  (spacing and capitals aside); without a highlight, the newest copy. Banners and
  tips which differ between visits therefore do not make new copies.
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
- A PDF has no page version: its file is kept instead, uploaded when the page is
  saved or annotated (and again on a later save if that failed). The address on
  the web is still the one which opens; the stored file is used when that fails to
  load. Deleting the page removes the file.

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

### Archive format

`rrweb-snapshot`, stored as gzipped JSON. The extension page `snapshot.html`
rebuilds it and runs the normal highlighting and notes on it. Archived pages are
untrusted content: the extension's content security policy stops their scripts
from running there. A web panel must do the same, e.g. with a sandboxed frame.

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
2. **Trimming is local only.** It bypasses the storage middleware, so it is never sent as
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

- A change to a page also sends its text to `page_texts`, unless the local text
  is empty. The change leaves the queue only after both succeed.
- Captured archives wait in a local upload queue, apart from the sync queue, and
  are removed from it once the server confirms them.
- Deleting a page removes its `page_texts` row, its versions and their files.
  Search never returns deleted pages.
  The extension drops its own copies too, including when the page was deleted
  on another device.
- One version can be deleted from the saved copy's banner. Notes are kept; one
  which pointed at it opens another copy holding its text, else the newest.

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

- **Drop** `followedList` and `followedListEntry` until sharing exists.
- **Filter** `settings` to a named list of keys. It can hold secrets, such as a
  Readwise API key.

Before upload, each record is cleaned: search index fields (`terms`,
`titleTerms`, `urlTerms`, `_body_terms`, `_comment_terms`) and screenshots are
removed, as is page text (see above), and dates become numbers.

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

Each push numbers its changes after the last one the server has from the device.

A device pushes before it pulls. A pulled record is skipped if the device has its
own unsent change for it.

**Conflicts:** the last change to reach the server wins, which is what the
original sync did: it overwrote the note without comparing edit times. The one
addition is that `record_history` keeps the replaced text. Deletions are kept as
markers, so other devices learn of them.

## Work needed in the extension

1. **Downloads** are done: our backend's `streamUpdates` feeds the existing
   incoming-data handler, which skips the storage middleware, so downloads are
   not sent back.
2. **Files** are done: saved page content, site icons and PDFs go to Supabase
   Storage through the engine's media backend. Pictures stay inside their note.
3. **Uploading what already exists** is done: it runs when an account is new to
   the database, or the server holds less than it once did.
4. **Check local search** finds pulled pages and notes.

## Search

The web app and the extension search as they did before: the web app for each
word anywhere in the text of what has synced, the extension its own index. At
the same time they ask `functions/search`, which answers with page addresses,
and add the pages it found to theirs, in one list, newest first. The extension
waits for the server only briefly once it has matches of its own.

- **Words:** generated `tsvector` columns beside `records` (titles, addresses,
  notes, highlights) and `page_texts`, so there is nothing to fill or keep in
  step. The start of a word is enough, and "quoted words" are matched together.
- **Page copies:** their text is searched too, in `page_versions` and in an
  index on the device. Each device
  fetches the text of copies made elsewhere, so a result found only in a copy
  says so on any of them. Vectors are not made of copies.
- **Typos:** a word nothing has is compared with titles and addresses
  (`pg_trgm`).
- **Chinese, Japanese, Korean:** Postgres does not split these into words, so
  they are looked for as plain text. PGroonga would rank them; not used yet.
- **Meaning (optional):** `functions/embed` splits page texts into parts and
  keeps a vector of each in `page_chunks` (`pgvector`), from an embeddings
  endpoint in the OpenAI format. Vectors name their model and have no fixed
  size, so changing model needs no migration. There is no vector index: one
  person's vectors are read through.

The extension shows the server's matches among the pages it holds. Without a
server, or while it cannot be reached, nothing changes. It asks only when every
part of a page is searched, not for `intitle` and the like.

Only page texts are embedded, not notes. Qdrant could replace the inside of
`functions/search` without the apps changing, if Postgres proves too slow or
ranks too poorly.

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

## Features which used Memex's servers

These still call them, and fail. None of them is needed for sync.

- **Need a server** (Supabase edge functions would do): AI summaries, YouTube
  transcripts, tweet previews.
- **Can likely be done in the extension:** link titles and previews.
- **Remove or repoint:** upgrade and checkout links, feedback and changelog
  pages.

## To do: web frontend

The web app is in `web/`. It reads the signed-in user's records directly, one
screenful at a time, and changes nothing. Still to come: making changes there,
search, and the control plane (server settings, accounts, AI) for use without
the extension.

## One sign-in for the extension and the web app

The web app address is all that needs entering: it publishes the server's address
and publishable key as `server.json`, which the extension reads on saving. That
wins over anything typed, as both must be on one server. Without a web app, or
one which publishes no such file, the server address and key are typed in.

With a web app, its `/auth` page is the one place the extension sends anyone to
sign up or in, as with memex.social: saving the address opens it, and so does
every "Login" in the extension. The extension's own form is only for use without
a web app.

With a web app address set in the extension, signing in to either signs in both,
as with memex.social, and the feed framed inside the extension is signed in.
The extension can also be signed in without any web app.

- The message flow is the original one (`src/authentication/background/
auth-sync.ts`, `web/src/services/auth/auth-sync.ts`): whichever is signed in
  makes a one-time code and the other uses it for a session of its own. The
  `login-token` function makes the code.
- The hosted web app messaged the extension directly. Chrome only allows that
  from sites named in the manifest, so for one's own address the extension adds
  `public/web-app-bridge.js` to its pages, frames included, to pass the messages.
- Signing out of the web app is kept to: it is not signed back in by the
  extension until someone signs in there.
- Logging out of the extension logs the web app out too, at once if it is open
  and otherwise when next opened. Or a web tab would sign the extension back in.

Without a web app address there is nowhere for the feed or a shared link to
open, so the extension hides the feed button and the invite links.

## Delete account

"Delete Account" on the extension's account page removes the signed-in account
through the `delete-account` function, which only ever deletes its caller.
Records and shared data go with the user, and `cleanup-files` removes the stored
files. `scripts/delete-account.mjs` does the same for an administrator.
An open web app, or one opened later beside the extension, signs out too.

The device keeps its data. Deleting is refused while the account holds changes
or files which this device has yet to download. Page copies which only the
server has are downloaded first, and nothing is deleted if that fails. The next
account signed in to is sent everything, even one other devices already use.

What may surprise:

- **Shared spaces:** their links stop working, and other people's replies and
  additions in them are lost. The device's own copies are still marked as shared,
  so signing in to a new account should publish them again (not yet tested).
- **Other devices:** they keep their data, but lose any page copy which only the
  server had.
- **Uploaded PDFs:** they are not downloaded first, so one uploaded from another
  device is lost.
- **Web app:** it has no delete button yet.

## Sharing and replies

This follows the original collections in `memex-common`
(`content-sharing/storage`, `content-conversations/storage`), which lived on
Memex's servers apart from a person's own synced data. Shared data is what other
people may read, so it gets its own tables. `records` stays readable by its owner
only.

| Table                            | Original collection         | Written by                   |
| -------------------------------- | --------------------------- | ---------------------------- |
| `profiles`                       | `user`                      | its person                   |
| `shared_lists`                   | `sharedList`                | owner, from their records    |
| `shared_list_entries`            | `sharedListEntry`           | owner's records, or a member |
| `shared_annotations`             | `sharedAnnotation`          | author                       |
| `shared_annotation_list_entries` | `sharedAnnotationListEntry` | author                       |
| `shared_list_roles`              | `sharedListRole`            | owner, or by using a key     |
| `conversation_replies`           | `conversationReply`         | any signed-in reader         |

**One way in for your own data.** The extension already syncs
`sharedListMetadata` (local list ID to shared ID), `sharedAnnotationMetadata`
and `annotationPrivacyLevels`. A list is shared when its owner has a
`sharedListMetadata` record for it. Database triggers on `records` then keep the
shared copy up to date, so an edit made in the extension or the web app reaches
readers without a second upload. A note is copied while its privacy level is
`SHARED` or `SHARED_PROTECTED`, or while it is `PROTECTED` and in a shared list
(shared to chosen lists only). Deleting the record, or unsharing, removes the
copy.

**Copying is done in parts.** A first upload shares every list in one push, and
copying all they hold within that request ran past its time limit, so it was
sent again for good. A list just shared now notes what it holds in
`share_backlog`. After its push the client calls `share_continue` until none is
left. A part is a fixed size however much there is, and is asked for smaller if
it runs out of time. Copying is apart from the push, so failing at it holds up
no upload. What remains is kept, and copied after a later push or when the
extension reconnects. Where no app asks, as when the browser is closed, a
pg_cron job (`finish_sharing`, every minute) copies the rest. Until it is done a
reader sees part of the list.

**How this differs from the original, and why.** Firebase copied a shared list in
chunks of 100 pages, in functions which ran after each write, with no browser
needed. If it was cut short, a retry skipped the list and left it partly filled.

- Postgres rather than Firestore: the backend has to be self-hostable, and
  Firebase is not.
- A request has 8 seconds: Supabase's default for someone signed in, so that one
  person cannot tie up the database. Raising it would only move the point at
  which a large share fails.
- Copying began inside the save: database triggers run within the request which
  writes, unlike functions run afterwards. Hence the parts.
- The app asks for each part, which fills a list within seconds. The scheduled
  job covers an app which stops asking, so copying needs no browser open, as in
  the original.

**Other people's writes** (replies, and entries or notes added by a member) go
straight into the shared tables through functions which check the role. They are
never put into the owner's `records`.

**A note's owner can reply to it while it is private.** Only they see the reply,
and it joins the shared note if the note is shared later. The original only had
replies on shared notes.

**Who can read and write**, as row-level security, taken from
`access-rules.ts`:

- A list which is not private can be read by anyone with its ID; a private one by
  its owner and people with a role.
- Adding entries and notes to a list needs `AddOnly` (400) or above.
- Keys are visible to the owner only. Joining is a function which takes the key,
  so keys cannot be listed by others.
- Replying needs a signed-in person who can read the note. Only the author of a
  reply can change or delete it.

As in the original, anyone with a shared note's link can read it, whether or not
it is in a list. IDs are therefore random, the table cannot be listed (a note is
fetched by ID through a function), and private notes are never copied into the
shared tables.

**Profiles.** `profiles` holds the name and public profile an account chooses to
set, read by ID through `get_profile`. Nothing is taken from the account, so no
email address becomes public.

**Not built yet:** invite keys (`shared_list_keys`) and joining, following lists
(`followedList`), which is also how a member's additions reach the owner's
extension, and notifications. There is no thread table: a conversation is the
replies to a note.

## Where it will run

The intended deployment is self-hosted Supabase over a Zalando Postgres cluster,
with files on Ceph (RBD or CephFS), not S3.

- **Files:** the extension only talks to the Storage API, so this is server
  configuration. Storage's `file` backend writes to a mounted volume (it keeps
  file details in extended attributes, which the volume must support);
  `STORAGE_BACKEND=s3` remains an option for others.
- **Postgres, to check before relying on it:** plain Zalando Postgres lacks what
  Supabase's image sets up: the `anon`, `authenticated` and `service_role`
  roles and the schemas its services expect. Live updates also need logical
  replication and `wal2json`, and Chinese search needs PGroonga or similar.
