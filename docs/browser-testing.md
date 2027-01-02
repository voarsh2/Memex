# Testing the extension in a real browser

Scripts in `scripts/` start Edge with the built extension in a throwaway
profile and drive it over the DevTools protocol. No Playwright or Puppeteer,
and the browser you use day to day is not touched.

```
npm run build
npm run smoke:retention
```

| Script             | Checks                                          | Needs                      |
| ------------------ | ----------------------------------------------- | -------------------------- |
| `smoke:background` | background startup and saving                   | nothing                    |
| `smoke:install`    | what a fresh install opens                      | nothing                    |
| `smoke:ui`         | extension pages                                 | nothing                    |
| `smoke:sidebar`    | the in-page sidebar                             | nothing                    |
| `smoke:sync`       | sign-up, upload, download, sharing, web app     | Supabase, and its Postgres |
| `smoke:retention`  | local copies, "Recent captures", account delete | Supabase's API only        |

The server is `SUPABASE_URL` and `SUPABASE_KEY`, else `web/public/server.json`.
See `supabase/README.md` for starting one. `smoke:sync` also connects to
Postgres on `127.0.0.1:54322`, so that port has to be reachable too.

Edge is looked for in the usual Windows places; `EDGE_PATH` overrides it.

## Writing a check

- `scripts/extension-cdp.mjs`: `launchExtension(dir)` gives `background` and
  `open(url)`, each with `evaluate`, `waitFor`, `send` and `screenshot`, and
  collects uncaught errors.
- `scripts/extension-drive.mjs`: throwaway accounts, a signed-in device,
  highlighting a page or PDF, clicking, and waiting for a state.
- `scripts/extension-retention-smoke.mjs` is the shortest end-to-end example.

In the background page, `bgModules`, `storageMan` and
`persistentStorageManager` are globals, so what was saved can be read directly.

## What goes wrong

- **Nothing happens on click.** Use `Input.dispatchMouseEvent` (`drive.click`),
  not `element.click()`, and bring the page to the front first.
- **The sidebar or tooltip is not found.** They are in shadow roots, under
  `#memex-sidebar-container` and `#memex-tooltip-container`.
- **A tab takes over.** A fresh install opens the account page; wait a few
  seconds after start.
- **Old behaviour.** The scripts load `extension/`: build again after changes,
  and don't build while a check is running.
- **A check hangs.** Run one at a time, and look for leftover `msedge.exe`
  processes whose command line has `memex-ui-smoke-`.

## Consumption-progress browser check

See [the consumption contract and remaining work](consumption-progress.md) for
the distinction between tested continuation snapshots and unfinished PDF/session
semantics.

Build both surfaces before running (do not build while the browser test runs):

```powershell
npm run dev
npm run web:build
npm run smoke:consumption-progress
```

This check uses the configured dev Supabase/Postgres and a disposable account,
logs into the web UI, uploads reader playback, downloads it into a second
extension profile, and creates a Space via the actual custom-list APIs.
The dashboard check observes YouTube iframe telemetry to verify the real
playback position, then tests a backward seek uploading to the server while
retaining the furthest position. A resume label alone is not a pass.
The final collection check requires visible saved progress in the web list.
Failures and screenshots are written under `tmp/consumption-progress-smoke/`.
The default video is a short, non-music clip. The check uses isolated Edge
profiles and does not reload your day-to-day extension; reload that unpacked
extension manually after rebuilding.

## Reading continuation and Continue

After rebuilding both applications, run:

```powershell
node scripts/reading-progress-browser-smoke.mjs
```

This uses a disposable account on the configured dev backend and a locally
served long article. It saves the article through the extension's custom-list
API, verifies opening alone creates no reading record, then uses real browser
wheel input and a visible dwell to record a location. It checks extension upload,
web reader explicit resume against the actual iframe scroll position, a web
write syncing back into the extension, and Continue navigation/results on both
surfaces. Continue now selects In progress in the normal saved-items results,
not a separate renderer or collection. The test includes an untouched saved
article which must not appear in In progress. Continue's web Resume is checked against the opened reader iframe:
the saved position must restore without a second click, using the existing saved
reader route rather than `/new`, and without creating another page-link/share.
Ordinary Annotate opens the reader without the explicit reading-restore intent.
The check also requires visible reading-position metadata, a phone-width progress
menu that stays inside the viewport, and filter controls in empty results.
The extension check
reopens the article, tests its explicit Resume, opens the actual tab launched
by Continue, and scrolls to the bottom using real input. Completion must show
`Read`, upload to the backend, survive scrolling back up, and remain visible
when the article is reopened. It then exercises Completed, Clear progress,
and Not started in the extension, verifies synced deletion and that an open
tracker does not recreate the cleared record, and repeats clearing in a
Space-scoped web view. Clearing must leave saved articles available.
The on-page control must also survive a same-article fragment URL change.
The phone-width check rejects logo/account-navigation overlap. Finally the
extension hovers the same result with and without a custom Space membership:
the progress controls must remain above the actual visible footer, with a
hit-test confirming they are not covered.
Outputs are under `tmp/reading-progress-smoke/`.

Reading locations are scroll ratios, not measured text coverage. Arbitrary
nested scroll containers are not covered by this check.

## PDF reading position

After building both applications, run:

```powershell
npm run smoke:pdf-progress
```

A disposable account and a generated multi-page PDF. It scrolls the PDF in the
extension's reader, resumes there, opens the same web address in the web reader,
resumes and scrolls further, and waits for the extension to receive that.
The new typed reading collection is an additive Storex/Dexie schema upgrade;
existing video rows do not need conversion or a dev profile reset. The upgrade
regression is `src/consumption-progress/background/storage.upgrade.test.ts`.

## PDF notes sidebar regression

After rebuilding the extension, run:

```powershell
node scripts/pdf-sidebar-browser-smoke.mjs
```

This opens the local PDF fixture in the extension's PDF.js reader and checks
that the notes editor renders, saves a note, and displays it after closing and
reopening the sidebar. It needs no account or external PDF. Outputs are under
`tmp/pdf-sidebar-smoke/`. This checks notes UI, not PDF consumption tracking.
