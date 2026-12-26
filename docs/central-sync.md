# Sync with your own server

The extension's own sync engine, with Supabase underneath:

| Part                                      | Code                            |
| ----------------------------------------- | ------------------------------- |
| Capture, queue, retry, applying downloads | `src/personal-cloud/background` |
| Sign-in                                   | `vendor/worldbrain-memex-common/ts/sync-server/auth.ts`       |
| Sending to and fetching from the server   | `src/sync/server/backend.ts`    |
| Files                                     | `src/sync/server/media.ts`      |
| What is sent, and under which key         | `vendor/worldbrain-memex-common/ts/sync-server/records.ts`    |
| Local changes to server rows and back     | `src/sync/server/translate.ts`  |
| Server calls, shared with the web app     | `memex-common/ts/sync-server`   |
| Database                                  | `supabase/`                     |

Pages, notes (with their pictures), spaces, page text, saved page content and
site icons go both ways. PDF files opened from disk are stored, to be fetched by
link. It is told of changes
through Supabase Realtime, as the original was by Firestore, and also looks on
start, hourly and on "sync now". Followed spaces are
not handled. Changes made while signed out are queued and sent at sign-in, to whichever
account signs in, and replace that record on the server.
A file which fails to upload is sent again with the next change you save, unless
the server refused it as too large or of the wrong type. Deleting an account leaves its files in storage. The design and what comes next: [backend-design.md](backend-design.md).

The server address is set in Settings; sign-in uses "Login to Memex".
`npm run smoke:sync` checks the whole path against a local Supabase.

To remove an account together with its stored files (deleting only the user
leaves the files behind), run `scripts/delete-account.mjs`; its first lines say
how.
