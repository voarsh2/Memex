-- Step 1 of docs/backend-design.md: records, devices and the sync functions.
--
-- Clients may read their own rows but never write a table directly: versions
-- are only trustworthy if every write goes through the functions below.

create table public.devices (
    user_id uuid not null references auth.users on delete cascade,
    id uuid not null, -- made by the extension
    name text,
    last_seq bigint not null default 0, -- highest change accepted
    created_at timestamptz not null default now(),
    primary key (user_id, id)
);

create table public.sync_state (
    user_id uuid primary key references auth.users on delete cascade,
    version bigint not null default 0 -- last version handed out
);

create table public.records (
    user_id uuid not null references auth.users on delete cascade,
    collection text not null,
    -- A key can be a long URL, which is too big for an index entry, so the
    -- primary key uses its hash
    key_hash bytea not null,
    key jsonb not null,
    data jsonb, -- null once deleted
    deleted boolean not null default false,
    version bigint not null,
    device_id uuid not null,
    schema_version date not null,
    changed_at timestamptz not null, -- device clock, for display only
    primary key (user_id, collection, key_hash),
    foreign key (user_id, device_id) references public.devices (user_id, id)
        on delete cascade deferrable initially deferred
);

create unique index records_by_version on public.records (user_id, version);

-- Earlier text written by the user, so an overwrite or deletion can be undone
create table public.record_history (
    id bigint generated always as identity primary key,
    user_id uuid not null references auth.users on delete cascade,
    collection text not null,
    key jsonb not null,
    data jsonb not null,
    version bigint not null, -- the version which was replaced
    replaced_at timestamptz not null default now()
);

create index record_history_by_user
    on public.record_history (user_id, collection, replaced_at);

alter table public.devices enable row level security;
alter table public.sync_state enable row level security;
alter table public.records enable row level security;
alter table public.record_history enable row level security;

revoke all on public.devices, public.sync_state, public.records,
    public.record_history from anon, authenticated;
grant select on public.devices, public.sync_state, public.records,
    public.record_history to authenticated;

create policy "read own" on public.devices for select to authenticated
    using (user_id = (select auth.uid()));
create policy "read own" on public.sync_state for select to authenticated
    using (user_id = (select auth.uid()));
create policy "read own" on public.records for select to authenticated
    using (user_id = (select auth.uid()));
create policy "read own" on public.record_history for select to authenticated
    using (user_id = (select auth.uid()));

create function public.register_device(p_device uuid, p_name text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_user uuid := auth.uid();
begin
    if v_user is null then
        raise exception 'not signed in' using errcode = '28000';
    end if;

    insert into public.devices (user_id, id, name)
    values (v_user, p_device, p_name)
    on conflict (user_id, id) do update
        set name = coalesce(excluded.name, public.devices.name);
end;
$$;

-- Takes CentralSyncChange objects (src/sync/central-sync.ts) and returns the
-- highest sequence now accepted from the device. Sending the same changes again
-- does nothing.
create function public.sync_push(
    p_device uuid,
    p_schema_version date,
    p_changes jsonb
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_user uuid := auth.uid();
    v_version bigint;
    v_last_seq bigint;
    v_change jsonb;
    v_seq bigint;
    v_collection text;
    v_key jsonb;
    v_hash bytea;
    v_data jsonb;
    v_deleted boolean;
    v_old public.records%rowtype;
begin
    if v_user is null then
        raise exception 'not signed in' using errcode = '28000';
    end if;
    if jsonb_typeof(p_changes) is distinct from 'array'
        or jsonb_array_length(p_changes) > 1000 then
        raise exception 'changes must be an array of at most 1000'
            using errcode = '22023';
    end if;

    -- Held until commit, so one person's pushes run one at a time and versions
    -- become visible in the order they were handed out. It must come before
    -- reading last_seq, or two retries of one push could both pass the check
    insert into public.sync_state (user_id) values (v_user)
        on conflict (user_id) do nothing;
    select version into v_version from public.sync_state
        where user_id = v_user for update;

    select last_seq into v_last_seq from public.devices
        where user_id = v_user and id = p_device;
    if not found then
        raise exception 'unknown device' using errcode = '22023';
    end if;

    for v_change in
        select value from jsonb_array_elements(p_changes)
        order by (value ->> 'sequence')::bigint
    loop
        v_seq := (v_change ->> 'sequence')::bigint;
        v_collection := v_change ->> 'collection';
        v_key := v_change -> 'key';
        v_deleted := v_change ->> 'operation' = 'delete';

        if v_seq is null or v_collection is null or v_key is null
            or coalesce(v_change ->> 'operation', '') not in ('put', 'delete')
            or (not v_deleted
                and jsonb_typeof(v_change -> 'value') is distinct from 'object')
        then
            raise exception 'malformed change' using errcode = '22023';
        end if;

        continue when v_seq <= v_last_seq;

        v_data := case when v_deleted then null else v_change -> 'value' end;
        v_hash := sha256(convert_to(v_key::text, 'UTF8'));

        select * into v_old from public.records
            where user_id = v_user
                and collection = v_collection
                and key_hash = v_hash;

        if found
            and v_collection in (
                'annotations',
                'customListDescriptions',
                'pageListEntryDescriptions'
            )
            and v_old.data is not null
            and v_old.data is distinct from v_data
        then
            insert into public.record_history
                (user_id, collection, key, data, version)
            values
                (v_user, v_collection, v_old.key, v_old.data, v_old.version);
        end if;

        v_version := v_version + 1;

        insert into public.records (
            user_id, collection, key_hash, key, data, deleted, version,
            device_id, schema_version, changed_at
        )
        values (
            v_user, v_collection, v_hash, v_key, v_data, v_deleted, v_version,
            p_device, p_schema_version,
            coalesce(
                to_timestamp((v_change ->> 'changedWhen')::double precision / 1000),
                now()
            )
        )
        on conflict (user_id, collection, key_hash) do update set
            data = excluded.data,
            deleted = excluded.deleted,
            version = excluded.version,
            device_id = excluded.device_id,
            schema_version = excluded.schema_version,
            changed_at = excluded.changed_at;

        v_last_seq := v_seq;
    end loop;

    update public.sync_state set version = v_version where user_id = v_user;
    update public.devices set last_seq = v_last_seq
        where user_id = v_user and id = p_device;

    return v_last_seq;
end;
$$;

-- Runs as the caller, so row-level security limits it to their own rows
create function public.sync_pull(p_after bigint default 0, p_limit int default 500)
returns table (
    version bigint,
    collection text,
    key jsonb,
    deleted boolean,
    data jsonb,
    device_id uuid,
    schema_version date,
    changed_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
    select r.version, r.collection, r.key, r.deleted, r.data, r.device_id,
        r.schema_version, r.changed_at
    from public.records r
    where r.user_id = (select auth.uid()) and r.version > p_after
    order by r.version
    limit least(greatest(p_limit, 1), 1000);
$$;

revoke execute on function public.register_device(uuid, text),
    public.sync_push(uuid, date, jsonb),
    public.sync_pull(bigint, int)
    from public, anon;
grant execute on function public.register_device(uuid, text),
    public.sync_push(uuid, date, jsonb),
    public.sync_pull(bigint, int)
    to authenticated;
