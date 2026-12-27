# Backend

Database schema for syncing Memex to a self-hosted Supabase. The design is in
[docs/backend-design.md](../docs/backend-design.md).

Devices, records, note history, page copies, sharing, and the functions in
`functions/`. The extension and the web app both use it.

This is for development. Production is the Kubernetes setup in
[deploy/supabase](../deploy/supabase/README.md).

## Firing up dev

From the top of the repository:

```sh
npm run dev:up                  # Supabase, then the web app on localhost:3000
npm run dev:up -- --restart     # also restart Supabase (keeps the data)
npm run dev:up -- --watch       # also rebuild the web app as files change
```

Supabase needs Docker. Where that is another machine, such as a Coder
workspace, name it in `dev-up.local.json` at the top of the repository (ignored
by Git):

```json
{ "ssh": "my-workspace-host", "dir": "/home/coder/project/memex-supabase" }
```

The script copies `supabase/` there, starts it and forwards its ports here. That
folder needs the Supabase CLI (`npm i -D supabase`).

- Restart after adding a function or changing `config.jsonc`.
- Only new migrations are applied. After editing one which has run, apply it by
  hand, or `npx supabase db reset`, which **wipes the data**.

The setup has default passwords: keep no real data in it and do not expose its
ports.

## Tests

From this repository, with the database port forwarded to this machine:

```sh
ssh -N -L 54322:127.0.0.1:54322 <workspace-host>
npm run test:backend
```

On Windows use `C:\Windows\System32\OpenSSH\ssh.exe` for Coder hosts.
`SUPABASE_DB_URL` overrides the address; only localhost is accepted. The tests
create users and delete them afterwards.
