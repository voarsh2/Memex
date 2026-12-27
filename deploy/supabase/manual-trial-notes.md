# Trial notes and remaining chart gap

The candidate Spilo image works with a three-instance Zalando cluster, but its
generated `pg_hba.conf` rejects non-TLS TCP connections from Kubernetes pods.

The pinned Supabase project chart can pass `DB_SSL=true` to Realtime and
Storage. This is now in `values.example.yaml`. Realtime has been verified
healthy with that setting.

The chart's Supavisor deployment does not currently expose an equivalent
database SSL setting in its values. If Supavisor remains required, inspect its
generated `DATABASE_URL` and add a supported chart-level override rather than
weakening PostgreSQL `hostnossl` rejection.

The post-bootstrap role cleanup is reproducible through:

```powershell
./deploy/supabase/prepare-database.ps1
```

Do not treat an interactive `ALTER ROLE` as the final procedure.

