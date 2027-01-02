-- A deletion leaves a marker (a record with no data), which tells the other
-- devices of it. Once they all have it, the marker and its key are removed.

alter table public.devices
    -- The highest version this device says it has applied
    add column pulled_version bigint not null default 0,
    -- When it last said so: devices from before this count from now
    add column seen_at timestamptz not null default now();

create index records_deletions on public.records (user_id, version)
    where deleted;

create function public.sync_acknowledge(p_device uuid, p_version bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_user uuid := auth.uid();
    v_version bigint;
    v_floor bigint;
begin
    if v_user is null then
        raise exception 'not signed in' using errcode = '28000';
    end if;
    -- The same lock as a push takes, so none is half way through
    select version into v_version from public.sync_state
        where user_id = v_user for update;

    update public.devices
        set pulled_version = greatest(
                pulled_version, least(p_version, coalesce(v_version, 0))),
            seen_at = now()
        where user_id = v_user and id = p_device;
    if not found then
        raise exception 'unknown device' using errcode = '22023';
    end if;

    -- The web app registers to write, and never pulls: nothing waits for it.
    -- TODO(sync/retention): adjust the 90 days to how long a device is really
    -- left unused. Too short and it misses deletions; too long and one which
    -- is gone for good holds every marker back that long.
    -- TODO(sync/retention): a device away longer than that keeps its own
    -- copies of what was deleted meanwhile, and sends one again if it is
    -- edited there. Telling those from what it never sent needs more than this.
    select min(pulled_version) into v_floor from public.devices
        where user_id = v_user
            and name is distinct from 'web'
            and seen_at > now() - interval '90 days';

    delete from public.records
        where user_id = v_user and deleted and version <= v_floor;
end;
$$;

revoke execute on function public.sync_acknowledge(uuid, bigint)
    from public, anon;
grant execute on function public.sync_acknowledge(uuid, bigint)
    to authenticated;
