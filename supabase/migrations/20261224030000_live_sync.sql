-- Devices are told when anything changes: this row moves on with every push.
-- It is watched rather than `records`, whose rows are large, and whose changes
-- Realtime did not deliver. Row-level security applies, so each person hears
-- only of their own.
alter publication supabase_realtime add table public.sync_state;
