-- Invite links, and what those invited may then add to a list. A link holds a
-- key which gives a role in one list to whoever signs in and opens it.

create table public.shared_list_keys (
    key text primary key,
    -- Not a reference, as a link may be made before the list has been uploaded.
    -- A key only counts if its maker owns the list
    list_id text not null,
    creator uuid not null references auth.users on delete cascade,
    role_id int not null check (role_id in (100, 200, 400, 800)),
    created_at timestamptz not null default now()
);
create index on public.shared_list_keys (list_id);
alter table public.shared_list_keys enable row level security;
revoke all on public.shared_list_keys from anon, authenticated;

create function public.create_list_key(
    p_list text,
    p_role int,
    p_key text default null
)
returns text
language plpgsql security definer set search_path = '' as $$
declare
    v_key text := coalesce(p_key, replace(gen_random_uuid()::text, '-', ''));
begin
    if auth.uid() is null or exists (select 1 from public.shared_lists
        where id = p_list and creator <> auth.uid())
    then
        raise exception 'only the owner can invite' using errcode = '42501';
    end if;
    -- A short key could be guessed
    if length(v_key) < 16 then
        raise exception 'key too short' using errcode = '22023';
    end if;
    insert into public.shared_list_keys (key, list_id, creator, role_id)
    values (v_key, p_list, auth.uid(), p_role)
    on conflict (key) do nothing;
    return v_key;
end
$$;

-- The owner's links: one to read and reply and one to add as well, made when
-- first asked for. A private list opens to nobody without one
create function public.get_list_keys(p_list text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
    if auth.uid() is not null and not exists (select 1 from public.shared_lists
        where id = p_list and creator <> auth.uid())
    then
        insert into public.shared_list_keys (key, list_id, creator, role_id)
        select replace(gen_random_uuid()::text, '-', ''), p_list, auth.uid(), r
        from unnest(array[100, 800]) r
        where not exists (select 1 from public.shared_list_keys k
            where k.list_id = p_list and k.creator = auth.uid()
                and k.role_id = r);
    end if;
    return (select coalesce(jsonb_agg(jsonb_build_object(
            'key', k.key, 'role', k.role_id) order by k.role_id), '[]')
        from public.shared_list_keys k
        where k.list_id = p_list and k.creator = auth.uid());
end
$$;

create function public.delete_list_key(p_list text, p_key text) returns void
language sql security definer set search_path = '' as $$
    delete from public.shared_list_keys
    where list_id = p_list and key = p_key and creator = auth.uid()
$$;

-- Who is inviting and to what, so that a private list can say to someone holding a good
-- key, signed in or not, that there is something to accept
create function public.get_invite(p_list text, p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
    select jsonb_build_object('creator', l.creator, 'title', l.title)
    from public.shared_list_keys k
    join public.shared_lists l on l.id = k.list_id and l.creator = k.creator
    where k.list_id = p_list and k.key = p_key
$$;
grant execute on function public.get_invite(text, text) to anon, authenticated;

-- False for a key which is no longer good. A role is only ever raised
create function public.accept_list_key(p_list text, p_key text)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
    v_owner uuid;
    v_role int;
begin
    if auth.uid() is null then
        raise exception 'sign in to join' using errcode = '42501';
    end if;
    select l.creator, k.role_id into v_owner, v_role
    from public.shared_list_keys k
    join public.shared_lists l on l.id = k.list_id and l.creator = k.creator
    where k.list_id = p_list and k.key = p_key;
    if not found then
        return false;
    end if;
    if v_owner = auth.uid() then
        return true;
    end if;
    insert into public.shared_list_roles as r (list_id, user_id, role_id)
    values (p_list, auth.uid(), v_role)
    on conflict (list_id, user_id) do update set
        role_id = greatest(r.role_id, excluded.role_id);
    -- Both then hear of what the other adds
    insert into public.list_follows (user_id, list_id)
    values (auth.uid(), p_list), (v_owner, p_list) on conflict do nothing;
    perform public.touch_feed(auth.uid(), false, true);
    perform public.touch_feed(v_owner, false, true);
    return true;
end
$$;

-- The lists a person's own records can add to: their own, and those they have
-- joined, under whichever ID each has in their records
create function public.writable_lists(p_user uuid)
returns table (id text, local_id bigint)
language sql stable security definer set search_path = '' as $$
    select l.id, l.local_id from public.shared_lists l where l.creator = p_user
    union
    select s.list_id, (r.key #>> '{}')::bigint
    from public.shared_list_roles s
    join public.records r on r.user_id = p_user
        and r.collection = 'sharedListMetadata'
        and r.data ->> 'remoteId' = s.list_id
    where s.user_id = p_user and s.role_id >= 400
        and r.key #>> '{}' ~ '^\d{1,18}$'
$$;

create or replace function public.refresh_shared_entry(
    p_user uuid,
    p_list bigint,
    p_page text
)
returns void
language plpgsql security definer set search_path = '' as $$
declare
    v_list text;
    v_entry jsonb := public.record_data(
        p_user, 'pageListEntries', jsonb_build_array(p_list, p_page));
    v_page jsonb := public.record_data(p_user, 'pages', to_jsonb(p_page));
    v_note text;
    v_id uuid;
begin
    select id into v_list from public.writable_lists(p_user)
        where local_id = p_list;
    if v_list is null then
        return;
    end if;

    if v_entry is null then
        delete from public.shared_list_entries
            where list_id = v_list and creator = p_user
                and md5(normalized_url) = md5(p_page);
    else
        -- A page link names its entry before the server has it
        select (r.data ->> 'sharedListEntry')::uuid into v_id
        from public.records r
        where r.user_id = p_user and r.collection = 'followedListEntry'
            and not r.deleted and r.key ->> 0 = v_list
            and r.key ->> 1 = p_page
            and r.data ->> 'sharedListEntry' ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$';

        insert into public.shared_list_entries as e (
            id, list_id, creator, normalized_url, original_url, title
        )
        values (
            coalesce(v_id, gen_random_uuid()), v_list, p_user, p_page,
            coalesce(v_entry ->> 'fullUrl', v_page ->> 'fullUrl', p_page),
            v_page ->> 'fullTitle'
        )
        on conflict (list_id, creator, md5(normalized_url)) do update set
            id = coalesce(v_id, e.id),
            original_url = excluded.original_url,
            title = excluded.title;
    end if;

    for v_note in
        select r.key #>> '{}' from public.records r
        where r.user_id = p_user and r.collection = 'annotations'
            and md5(r.data ->> 'pageUrl') = md5(p_page)
    loop
        perform public.refresh_shared_note(p_user, v_note);
    end loop;
end
$$;

create function public.name_shared_entry() returns trigger
    language plpgsql security definer set search_path = '' as $$
begin
    perform public.refresh_shared_entry(new.user_id, l.local_id, new.key ->> 1)
    from public.writable_lists(new.user_id) l
    where l.id = new.key ->> 0;
    return null;
end
$$;
revoke execute on function public.name_shared_entry()
    from public, anon, authenticated;

create trigger name_shared_entry after insert or update on public.records
    for each row
    when (new.collection = 'followedListEntry' and not new.deleted)
    execute function public.name_shared_entry();

create or replace function public.refresh_shared_note(p_user uuid, p_url text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
    v_meta jsonb := public.record_data(
        p_user, 'sharedAnnotationMetadata', to_jsonb(p_url));
    v_note jsonb := public.record_data(p_user, 'annotations', to_jsonb(p_url));
    v_level text := public.record_data(
        p_user, 'annotationPrivacyLevels', jsonb_build_array(p_url))
        ->> 'privacyLevel';
    v_id text := v_meta ->> 'remoteId';
    -- AnnotationPrivacyLevels in memex-common. A shared note goes wherever its
    -- page is; a protected one only to the lists it has been put in
    v_shared boolean := coalesce(v_level, '') in ('200', '300');
    v_listed boolean := coalesce(v_level, '') = '0' and exists (
        select 1 from public.writable_lists(p_user) l
        where public.record_data(
            p_user, 'annotListEntries',
            jsonb_build_array(l.local_id, p_url)) is not null
    );
begin
    -- Private notes are never copied. A short ID could be guessed
    if v_note is null or v_note ->> 'pageUrl' is null
        or not (v_shared or v_listed)
        or coalesce(length(v_id), 0) < 16
    then
        delete from public.shared_annotations
            where creator = p_user and md5(local_id) = md5(p_url);
        return;
    end if;

    delete from public.shared_annotations
        where creator = p_user and md5(local_id) = md5(p_url) and id <> v_id;
    insert into public.shared_annotations as s (
        id, creator, local_id, normalized_page_url, comment, body, selector
    )
    values (
        v_id, p_user, p_url, v_note ->> 'pageUrl', v_note ->> 'comment',
        v_note ->> 'body', v_note -> 'selector'
    )
    on conflict (id) do update set
        comment = excluded.comment,
        body = excluded.body,
        selector = excluded.selector,
        updated_at = now()
    -- Someone else's ID is left alone
    where s.creator = p_user;

    if not exists (select 1 from public.shared_annotations
        where id = v_id and creator = p_user)
    then
        return;
    end if;

    -- Replies written while it was private, or under an earlier shared ID
    update public.conversation_replies
        set annotation_id = v_id
        where page_creator = p_user and md5(local_id) = md5(p_url)
            and annotation_id is distinct from v_id;

    -- Those it stays in are left as they are, keeping when it was added, which
    -- is what tells others of something new
    with wanted as (
        select l.id from public.writable_lists(p_user) l
        where (
            public.record_data(p_user, 'annotListEntries',
                jsonb_build_array(l.local_id, p_url)) is not null
            or (
                v_shared
                and coalesce(v_meta ->> 'excludeFromLists', 'false') <> 'true'
                and public.record_data(p_user, 'pageListEntries',
                    jsonb_build_array(l.local_id, v_note ->> 'pageUrl'))
                    is not null
            )
        )
    ), dropped as (
        delete from public.shared_annotation_list_entries e
        where e.annotation_id = v_id
            and e.list_id not in (select id from wanted)
    )
    insert into public.shared_annotation_list_entries (list_id, annotation_id)
    select id, v_id from wanted
    on conflict do nothing;
end
$$;

create or replace function public.get_followed_lists() returns jsonb
language sql stable security definer set search_path = '' as $$
    select coalesce(jsonb_agg(jsonb_build_object(
        'id', l.id, 'creator', l.creator, 'title', l.title,
        'description', l.description, 'createdAt', l.created_at,
        'updatedAt', l.updated_at,
        'role', public.list_role(l.id)) order by l.title), '[]')
    from public.list_follows f
    join public.shared_lists l on l.id = f.list_id
    where f.user_id = auth.uid() and public.can_read_list(l.id)
$$;

revoke execute on function public.create_list_key(text, int, text),
    public.get_list_keys(text),
    public.delete_list_key(text, text),
    public.accept_list_key(text, text),
    public.writable_lists(uuid)
    from public, anon, authenticated;
grant execute on function public.create_list_key(text, int, text),
    public.get_list_keys(text),
    public.delete_list_key(text, text),
    public.accept_list_key(text, text)
    to authenticated;

-- Whose each list ID is, kept after the list is unshared. Without it, someone
-- who has the ID could take it over: what anyone's records name gets shared
create table public.shared_list_owners (
    list_id text primary key,
    -- Not a reference: a deleted account's IDs stay taken
    creator uuid not null
);
alter table public.shared_list_owners enable row level security;
revoke all on public.shared_list_owners from anon, authenticated;
insert into public.shared_list_owners (list_id, creator)
select id, creator from public.shared_lists;

-- Someone else's ID is left alone
create function public.claim_list_id() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
    insert into public.shared_list_owners (list_id, creator)
    values (new.id, new.creator) on conflict do nothing;
    if exists (select 1 from public.shared_list_owners
        where list_id = new.id and creator <> new.creator)
    then
        return null;
    end if;
    return new;
end
$$;
revoke execute on function public.claim_list_id()
    from public, anon, authenticated;
create trigger claim_id before insert on public.shared_lists
    for each row execute function public.claim_list_id();

-- A joined list removed from one's records is one left, so that it is not put
-- back, and accepting an invitation again brings it
-- TODO: leaving also takes out the pages one added, as removing a list removes
-- its entries first. Decide whether those should stay in the owner's list
create function public.leave_removed_list() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
    v_list text := public.record_data(
        new.user_id, 'sharedListMetadata', new.key) ->> 'remoteId';
begin
    if exists (select 1 from public.shared_list_roles
        where list_id = v_list and user_id = new.user_id)
    then
        delete from public.shared_list_roles
            where list_id = v_list and user_id = new.user_id;
        delete from public.list_follows
            where list_id = v_list and user_id = new.user_id;
        perform public.touch_feed(new.user_id, false, true);
    end if;
    return null;
end
$$;
revoke execute on function public.leave_removed_list()
    from public, anon, authenticated;
create trigger leave_removed_list after insert or update on public.records
    for each row
    when (new.collection = 'customLists' and new.deleted)
    execute function public.leave_removed_list();

-- Lets the page function fetch for a visitor who is not signed in
create function public.is_shared_page(p_url text) returns boolean
language sql stable security definer set search_path = '' as $$
    select exists (
        select 1 from public.shared_list_entries e
        join public.shared_lists l on l.id = e.list_id
        where e.original_url = p_url and not l.private
    )
$$;
grant execute on function public.is_shared_page(text) to anon, authenticated;
