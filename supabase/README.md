# Backend

Database schema for syncing Memex to a self-hosted Supabase. The design is in
[docs/backend-design.md](../docs/backend-design.md).

So far: devices, records, note history, and the register, push and pull
functions. The extension does not use them yet.

## Running it

Docker is needed where Supabase runs. In a Coder workspace, from a folder
holding this `supabase/` directory:

```sh
npm i -D supabase
npx supabase init    # once, if there is no supabase/config.jsonc
npx supabase start   # applies the migrations to a new database
npx supabase db reset   # re-applies them; wipes the data
```

This is a development setup with default passwords. Do not keep real data in it
or expose its ports.

## Tests

From this repository, with the database port forwarded to this machine:

```sh
ssh -N -L 54322:127.0.0.1:54322 <workspace-host>
npm run test:backend
```

On Windows use `C:\Windows\System32\OpenSSH\ssh.exe` for Coder hosts.
`SUPABASE_DB_URL` overrides the address; only localhost is accepted. The tests
create users and delete them afterwards.
