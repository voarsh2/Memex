# Memex web app

The web app for shared spaces, pages and notes, from
[Memex Social](https://github.com/voarsh2/Memex-Social) (`frontend/`, branch
`master`), with its history. It uses the extension's shared code in `vendor/`,
and `src/` of this repository where that code reaches back into it.

`npm run dev:up` starts Supabase and this app together: see
[supabase/README.md](../supabase/README.md). Or by itself:

```sh
npm run web:build     # to tmp/web
npm run web:preview   # serve it on http://localhost:3000
npm run web:dev       # rebuild as files change; preview in a second terminal
```

There is no Vite dev server: shared code in `vendor/` imports some types as if
they were values, which a build accepts and the dev server does not.

Run these from the top of the repository, where its packages are installed.

## Showing your library

Copy `public/server.example.json` to `public/server.json` (ignored by Git), put
in your Supabase address and publishable key, and build. Sign in with the
account you made in the extension.

You get your spaces, each space's pages, your notes, and the copy saved of a
page where there is one. It reads what a screen needs as you go. You can also
share spaces and add pages, notes and replies, which reach the extension. Tags
are not there yet.

Signing in to the extension does not sign you in here; see "one sign-in" in
[docs/backend-design.md](../docs/backend-design.md).

## Without a server

With no `server.json` it uses in-browser storage, which starts empty and forgets
on reload. To look at it with example data from `fixtures/`, name a scenario
from `src/scenarios/` in the address:

    http://localhost:3000/c/default-list?scenario=content-sharing/collection-details.annotations

Firebase code from the original is still here but is not used.

To bring in later changes from Memex Social, split its `frontend/` folder out
with `git subtree split`, then `git subtree merge --prefix=web`. Expect
conflicts in imports: this copy reads the shared code from `ts/`, not `lib/`.
