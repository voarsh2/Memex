# Memex Supabase deployment

This directory is the reproducible deployment plan for the Memex sync backend.

The target architecture is:

```text
Cloudflare Tunnel (public HTTPS)
        |
        v
Supabase Envoy ClusterIP (HTTP, internal only)
        |
        +-- Auth / REST / Realtime / Storage
        |
        v
Zalando PostgreSQL: memex-db
```

The deployment uses the pinned community `supabase-community/supabase-kubernetes`
charts through the cluster's ChartMuseum. The database is a dedicated Zalando
cluster in the `memex` namespace. There is intentionally no Kubernetes Ingress
or cert-manager requirement; Cloudflare terminates HTTPS.

## Current trial strategy

`memex-db` is currently empty and disposable. The first trial may recreate it
with the candidate `klosowsk/spilo-supabase` image. Do not use this procedure
against a database containing real data until the image, failover, bootstrap,
backup, and restore checks pass.

The candidate image is not an official Supabase or Zalando release. It must be
treated as a test dependency, pinned by digest after inspection, and preferably
mirrored into Harbor before a durable deployment.

## Order of operations

1. Run `preflight.ps1`.
2. Recreate or update the empty Zalando cluster with the candidate image.
3. Run `prepare-database.ps1` after the database bootstrap.
4. Verify PostgreSQL HA and Supabase extensions.
5. Publish the pinned Supabase charts to ChartMuseum.
6. Install `supabase-operator`.
7. Install or upgrade `supabase-project` with `values.example.yaml` copied to a
   private, ignored values file.
8. Apply the repository migrations with `apply-migrations.ps1`.
9. Configure Cloudflare Tunnel to the generated Envoy service.
10. Run `verify.ps1` and the Memex backend tests.

The backend test runner is reproducible and discovers the current Zalando
leader before forwarding PostgreSQL:

```powershell
./deploy/supabase/test-backend.ps1
```

## Edge Functions

`page` fetches web pages for the web app's reader, `ai` passes chat requests to your AI gateway, `search` and `embed`
search your pages, and `cleanup-files` deletes the
stored files of accounts which are gone. `values.example.yaml` has Edge Runtime
pull them from Git: set `AI_GATEWAY_URL`, and `GIT_BRANCH` to a pushed branch.

```sh
kubectl -n memex rollout status deployment/<project>-edge-runtime
kubectl -n memex logs deployment/<project>-edge-runtime -c functions-sync
curl -i https://memex.hosttweb.com/functions/v1/ai   # 401 means it runs
```

The database asks `cleanup-files` to run when an account is deleted. Check it
has what that needs, and tell it where the function is (the Envoy service):

```sql
select extname from pg_extension where extname in ('pg_net', 'supabase_vault');
select vault.create_secret(
    'http://<envoy-service>.memex.svc:8000/functions/v1/cleanup-files',
    'cleanup_files_url'
);
```

Without `supabase_vault` the cleanup migration makes deleting accounts fail.

Apply new migrations before pushing functions which need them.

### Searching by meaning (optional)

Set `EMBEDDING_URL` and `EMBEDDING_MODEL` (see `values.example.yaml`), and tell
the database where the `embed` function is:

```sql
select vault.create_secret(
    'http://<envoy-service>.memex.svc:8000/functions/v1/embed',
    'embed_url'
);
select vault.create_secret(
    '<random internal token>',
    'embed_token'
);
```

Set the same token as `EMBED_INTERNAL_TOKEN` for the `embed` function. The
function rejects requests without this database-to-function token; disabling
JWT verification in `config.jsonc` does not make the embedding job public.

Existing pages are embedded a few parts at a time, one run a minute. On a slow
endpoint a large library takes days; search by words works meanwhile. The `search`
function logs how near the nearest pages were, for choosing
`EMBEDDING_MAX_DISTANCE`. Vectors of a model no longer used can be deleted from
`page_chunks`.

A query is embedded while the person waits, and is given 2 seconds. Ollama in a
container with a CPU limit may start more threads than it has, taking tens of
seconds: set the model's `num_thread` to its CPU limit, with a Modelfile:

```text
FROM jina/jina-embeddings-v2-small-en
PARAMETER num_thread 2
```

## Secrets

Never commit database passwords, JWT secrets, service keys, SMTP credentials,
Cloudflare tunnel tokens, or Harbor credentials. The scripts accept a path to a
local ignored secret file or use an already-created Kubernetes Secret.

## Storage

Supabase Storage uses a filesystem backend. Multi-replica Storage requires a
shared filesystem volume, so the intended class is `ceph-filesystem` with
`ReadWriteMany`. Before production use, verify multi-node mounts, permissions,
POSIX locking, and extended attributes.

Ceph replication is not a backup. A complete recovery plan includes the
PostgreSQL WAL-G/PITR backup, the Storage volume, the generated Supabase key
secrets, and the deployment values.
