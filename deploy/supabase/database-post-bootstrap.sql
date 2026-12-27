-- Memex-specific cleanup for the candidate Spilo Supabase image.
--
-- The image's initialization can leave session_preload_libraries=pg_net or
-- safeupdate on platform roles. The latter is not present in the image and
-- causes PostgREST/Realtime/Storage connections to fail. Keep this script
-- idempotent and run it after the cluster bootstrap, before Supabase services
-- are considered ready.

ALTER ROLE authenticator RESET session_preload_libraries;
ALTER ROLE supabase_admin RESET session_preload_libraries;
ALTER ROLE supabase_auth_admin RESET session_preload_libraries;
ALTER ROLE supabase_storage_admin RESET session_preload_libraries;
ALTER ROLE anon RESET session_preload_libraries;
ALTER ROLE authenticated RESET session_preload_libraries;

-- The candidate image leaves auth/storage migrations owned by supabase_admin.
-- These grants let the service-specific admins create their migration tables
-- in the schemas used by the chart.
GRANT USAGE, CREATE ON SCHEMA public TO supabase_auth_admin;
GRANT USAGE, CREATE ON SCHEMA public TO supabase_storage_admin;


-- The trial image can pre-create auth.oauth_clients with the older shape while
-- the chart's Auth image expects client_id. This is safe on the disposable
-- cluster and idempotent; the column is required before Auth can finish its
-- migration 20250731150234.
DO $$
BEGIN
  IF to_regclass('auth.oauth_clients') IS NOT NULL THEN
    ALTER TABLE auth.oauth_clients
      ADD COLUMN IF NOT EXISTS client_id text;
    CREATE UNIQUE INDEX IF NOT EXISTS oauth_clients_client_id_key
      ON auth.oauth_clients (client_id);
  END IF;
END $$;

-- Auth can leave this foreign key behind without completing the migration when a
-- previous startup was interrupted. The official migration recreates it with
-- the same definition, so remove only this named constraint before retrying.
ALTER TABLE IF EXISTS auth.sessions
  DROP CONSTRAINT IF EXISTS sessions_oauth_client_id_fkey;
