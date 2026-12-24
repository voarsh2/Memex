# Vendored packages

The extension builds and tests against the sources in `vendor/`. It does not
use git submodules.

## Versions

Recorded on 24 December 2026. "On npm" means a release with the same name and
version number exists. The contents have **not** been compared, and several
vendored sources carry local fixes, so do not assume they match.

| Package (`vendor/` folder) | Version | On npm (published) | `develop` submodule pin | This branch's pin |
| --- | --- | --- | --- | --- |
| `@worldbrain/memex-common` | 0.0.1 | no | `834f636bba` | `2d8c3c8d21` |
| `@worldbrain/memex-stemmer` | 0.1.0 | yes (2019-01-09) | `f227df770b` | `f227df770b` |
| `@worldbrain/storex` | 0.4.1 | yes (2020-03-20) | `c1ae1c06c4` | `ca35f5a7c6` |
| `@worldbrain/storex-backend-dexie` | 0.3.1 | yes (2020-03-20) | `6626b0b586` | `b8949ced7c` |
| `@worldbrain/storex-middleware-change-watcher` | 0.1.1 | yes (2020-03-20) | `8c7daf3933` | `0a670d0ed9` |
| `@worldbrain/storex-pattern-modules` | 0.4.0 | yes (2020-03-20) | `2504ded764` | `2504ded764` |
| `@worldbrain/storex-sync` | 0.1.1 | yes (2019-03-13) | `2999ec79d7` | `1c9b6828fc` |
| `page-metadata-parser` | 1.1.4 | yes (2019-06-25) | from npm | not a submodule |
| `remove-stopwords` | 1.0.3 | yes (2017-09-21) | from npm | not a submodule |

`vendor/worldbrain-memex-common` started as a clone of
`https://github.com/voarsh2/memex-common.git` at commit `243fc63d`, with changes
made on top. It is now ordinary files in this repository; split it out again from
that commit if wanted.

`user-logic`, `ui-logic-core` and `ui-logic-react` come from npm
(installed: 0.0.1, 0.1.2 and 0.1.6).

The vendored stemmer lacked files which the extension imports
(`transformPageHTML`, `listNameStemmer`); stand-ins live in
`src/page-analysis/transform-page-html.ts` and `src/search/stemmers/index.ts`.
Comparing with the npm release or commit `f227df770b` may recover the originals.

## Former submodules

The 15 entries under `external/` were removed once the vendored copies were
committed. Their pinned commits are in the history at `22a8f373d`, and in the
table above for the packages still in use.
