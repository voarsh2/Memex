# Sync with your own server

The extension's own sync engine, with Supabase underneath:

| Part                                      | Code                                                       |
| ----------------------------------------- | ---------------------------------------------------------- |
| Capture, queue, retry, applying downloads | `src/personal-cloud/background`                            |
| Sign-in                                   | `vendor/worldbrain-memex-common/ts/sync-server/auth.ts`    |
| Sending to and fetching from the server   | `src/sync/server/backend.ts`                               |
| Files                                     | `src/sync/server/media.ts`                                 |
| What is sent, and under which key         | `vendor/worldbrain-memex-common/ts/sync-server/records.ts` |
| Local changes to server rows and back     | `src/sync/server/translate.ts`                             |
| Server calls, shared with the web app     | `memex-common/ts/sync-server`                              |
| Database                                  | `supabase/`                                                |

Pages, notes (with their pictures), spaces, page text, saved page content and
site icons go both ways. PDF files opened from disk are stored, to be fetched by
link. It is told of changes through Supabase Realtime, as the original was by
Firestore, and also looks on start, hourly and on "sync now". Followed spaces
are intentionally not handled. Changes made while signed out are queued and
sent at sign-in, to whichever account signs in, and replace that record on the
server.

Page-content and site-icon uploads retry when a later local change asks for
them. The media-record notification is durable and retries independently after
the file upload succeeds; PDFs use that same notification path, so they do not
need a later page overwrite. A server rejection such as a size or type limit is
not retried. The design and what comes next:
[backend-design.md](backend-design.md).

The server address is set in Settings; sign-in uses "Login to Memex".
`npm run smoke:sync` checks the whole path against a local Supabase.

Deleting a user, in Studio or otherwise, removes their records, and the
database then asks the `cleanup-files` function to remove their stored files.
The function must be deployed for that. Where it is not at
`http://kong:8000/functions/v1/cleanup-files` from the database, store its
address once:

```sql
select vault.create_secret('https://YOUR_HOST/functions/v1/cleanup-files', 'cleanup_files_url');
```

It can be called by hand too, and removes whatever an earlier run missed.
`scripts/delete-account.mjs` still works without it.
