-- A first upload shares every space in one push. Each of a space's pages was
-- copied one at a time, with several lookups and a notification each, which ran
-- past the 8 seconds a signed-in request is given: the push was rolled back and
-- sent again for good.

-- As before, but one's own list is looked up directly: writable_lists reads
-- every list one has, which was most of the time taken for each page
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
    v_link text;
    v_id uuid;
begin
    select id into v_list from public.shared_lists
        where creator = p_user and local_id = p_list;
    -- Or a list joined as someone who can add to it
    if v_list is null then
        select id into v_list from public.writable_lists(p_user)
            where local_id = p_list;
    end if;
    if v_list is null then
        return;
    end if;

    if v_entry is null then
        delete from public.shared_list_entries
            where list_id = v_list and creator = p_user
                and md5(normalized_url) = md5(p_page);
    else
        -- A page link names its entry before the server has it
        v_link := public.record_data(p_user, 'followedListEntry',
            jsonb_build_array(v_list, p_page)) ->> 'sharedListEntry';
        if v_link ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$' then
            v_id := v_link::uuid;
        end if;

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

-- What a list just shared holds, yet to be copied. A request does a fixed
-- amount of this, however much there is, so none runs out of time; and what is
-- left stays here until it is done. Unsharing the list drops it
create table public.share_backlog (
    user_id uuid not null references auth.users on delete cascade,
    list_id text not null references public.shared_lists on delete cascade,
    kind text not null check (kind in ('page', 'note')),
    url text not null -- of the page, or of the note
);
-- A URL can be too long for an index entry
create unique index share_backlog_item
    on public.share_backlog (list_id, kind, md5(url));
create index share_backlog_by_user on public.share_backlog (user_id, kind);
alter table public.share_backlog enable row level security;
revoke all on public.share_backlog from anon, authenticated;

-- One notification for each list, however many pages were added at once
create or replace function public.on_list_entry() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
    perform public.notify_list(a.list_id, a.creator)
        from (select distinct list_id, creator from added) a;
    return null;
end
$$;
drop trigger notify on public.shared_list_entries;
create trigger notify after insert on public.shared_list_entries
    referencing new table as added
    for each statement execute function public.on_list_entry();

-- As before, but what a list just shared already holds is noted, to be copied a
-- part at a time
create or replace function public.refresh_shared_list(p_user uuid, p_list bigint)
returns void
language plpgsql security definer set search_path = '' as $$
declare
    v_meta jsonb := public.record_data(
        p_user, 'sharedListMetadata', to_jsonb(p_list));
    v_list jsonb := public.record_data(p_user, 'customLists', to_jsonb(p_list));
    v_id text := v_meta ->> 'remoteId';
    v_new boolean;
begin
    if v_list is null or coalesce(length(v_id), 0) < 16 then
        delete from public.shared_lists
            where creator = p_user and local_id = p_list;
        return;
    end if;

    v_new := not exists (select 1 from public.shared_lists
        where creator = p_user and local_id = p_list and id = v_id);
    delete from public.shared_lists
        where creator = p_user and local_id = p_list and id <> v_id;
    insert into public.shared_lists as s (
        id, creator, local_id, title, description, private
    )
    values (
        v_id, p_user, p_list, coalesce(v_list ->> 'name', ''),
        public.record_data(p_user, 'customListDescriptions', to_jsonb(p_list))
            ->> 'description',
        coalesce(v_meta ->> 'private', 'false') = 'true'
    )
    on conflict (id) do update set
        title = excluded.title,
        description = excluded.description,
        private = excluded.private,
        updated_at = now()
    where s.creator = p_user and s.local_id = p_list;

    -- A list just shared takes what it already holds. Someone else's ID is
    -- left alone, so there is then no list to fill
    if not v_new or not exists (select 1 from public.shared_lists
        where id = v_id and creator = p_user and local_id = p_list)
    then
        return;
    end if;

    insert into public.share_backlog (user_id, list_id, kind, url)
    select p_user, v_id, 'page', e.data ->> 'pageUrl'
    from public.records e
    where e.user_id = p_user and e.collection = 'pageListEntries'
        and e.data ->> 'listId' = p_list::text
    on conflict do nothing;

    insert into public.share_backlog (user_id, list_id, kind, url)
    select p_user, v_id, 'note', n.url from (
        select a.url
        from public.records e
        -- Looked up page by page, here and in share_some: a new account has no
        -- statistics, and the planner then reads all of it for every row.
        -- "offset 0" keeps it from turning these back into ordinary joins
        cross join lateral (
            select r.key #>> '{}' as url from public.records r
            where r.user_id = p_user and r.collection = 'annotations'
                and md5(r.data ->> 'pageUrl') = md5(e.data ->> 'pageUrl')
            offset 0
        ) a
        where e.user_id = p_user and e.collection = 'pageListEntries'
            and e.data ->> 'listId' = p_list::text
        union
        select r.data ->> 'url' from public.records r
        where r.user_id = p_user and r.collection = 'annotListEntries'
            and r.data ->> 'listId' = p_list::text
    ) n
    -- A note never shared has no copy to make
    where public.record_data(
        p_user, 'sharedAnnotationMetadata', to_jsonb(n.url)) is not null
    on conflict do nothing;
end
$$;

-- Which lists hold a page or a note is looked up, rather than asked of every
-- list one has, for each note and page which changes
create index records_by_entry_page
    on public.records (user_id, md5(data ->> 'pageUrl'))
    where collection = 'pageListEntries';
create index records_by_entry_note
    on public.records (user_id, md5(data ->> 'url'))
    where collection = 'annotListEntries';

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
        select 1 from public.records e
        join public.writable_lists(p_user) l
            on l.local_id::text = e.data ->> 'listId'
        where e.user_id = p_user and e.collection = 'annotListEntries'
            and md5(e.data ->> 'url') = md5(p_url)
            and e.data ->> 'url' = p_url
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
    with held as (
        -- The lists holding the note, or its page
        select e.data ->> 'listId' as local_id from public.records e
        where e.user_id = p_user and e.collection = 'annotListEntries'
            and md5(e.data ->> 'url') = md5(p_url)
            and e.data ->> 'url' = p_url
        union
        select e.data ->> 'listId' from public.records e
        where v_shared
            and coalesce(v_meta ->> 'excludeFromLists', 'false') <> 'true'
            and e.user_id = p_user and e.collection = 'pageListEntries'
            and md5(e.data ->> 'pageUrl') = md5(v_note ->> 'pageUrl')
            and e.data ->> 'pageUrl' = v_note ->> 'pageUrl'
    ), wanted as (
        select l.id from public.writable_lists(p_user) l
        join held h on h.local_id = l.local_id::text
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

create or replace function public.share_record() returns trigger
    language plpgsql security definer set search_path = '' as $$
declare
    v_first text := case jsonb_typeof(new.key)
        when 'array' then new.key ->> 0 else new.key #>> '{}' end;
    v_url text;
    v_list bigint;
begin
    if new.collection in (
        'sharedListMetadata', 'customLists', 'customListDescriptions'
    ) then
        if v_first ~ '^\d{1,18}$' then
            perform public.refresh_shared_list(new.user_id, v_first::bigint);
        end if;
    elsif new.collection = 'pageListEntries' then
        if v_first ~ '^\d{1,18}$' then
            perform public.refresh_shared_entry(
                new.user_id, v_first::bigint, new.key ->> 1);
        end if;
    elsif new.collection = 'annotListEntries' then
        perform public.refresh_shared_note(new.user_id, new.key ->> 1);
    elsif new.collection in (
        'annotations', 'annotationPrivacyLevels', 'sharedAnnotationMetadata'
    ) then
        perform public.refresh_shared_note(new.user_id, v_first);
    elsif new.collection = 'pages' then
        -- A new title or address, for the shared lists holding the page
        for v_list in
            select l.local_id from public.records e
            join public.shared_lists l on l.creator = new.user_id
                and l.local_id::text = e.data ->> 'listId'
            where e.user_id = new.user_id and e.collection = 'pageListEntries'
                and md5(e.data ->> 'pageUrl') = md5(v_first)
                and e.data ->> 'pageUrl' = v_first
        loop
            perform public.refresh_shared_entry(new.user_id, v_list, v_first);
        end loop;
    end if;
    return null;
end
$$;

-- A note's lists are looked for by the note. The primary key starts with the
-- list, so each note read the whole table, everyone's
create index shared_annotation_list_entries_by_note
    on public.shared_annotation_list_entries (annotation_id);

-- Copies the next part, of at most p_size pages, and says how much is left.
-- Callers hold the person's sync_state row, so that a change cannot arrive in
-- the middle
create function public.share_some(p_user uuid, p_size int) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
    -- Each takes around a second at most. A note costs far more than a page
    c_pages constant int := least(greatest(coalesce(p_size, 500), 1), 500);
    c_notes constant int := greatest(c_pages / 5, 1);
    v_note text;
begin
    if exists (select 1 from public.share_backlog
        where user_id = p_user and kind = 'page')
    then
        with taken as (
            delete from public.share_backlog
            -- An array, so that the part is picked once. As a subquery it may
            -- be run again for every row, taking more than its limit
            where ctid = any(array(
                select ctid from public.share_backlog
                where user_id = p_user and kind = 'page' limit c_pages
            ))
            returning list_id, url
        )
        insert into public.shared_list_entries (
            id, list_id, creator, normalized_url, original_url, title
        )
        select
            coalesce(
                case when f.data ->> 'sharedListEntry'
                    ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$'
                then (f.data ->> 'sharedListEntry')::uuid end,
                gen_random_uuid()),
            t.list_id, p_user, t.url,
            coalesce(e.data ->> 'fullUrl', p.data ->> 'fullUrl', t.url),
            p.data ->> 'fullTitle'
        from taken t
        join public.shared_lists l on l.id = t.list_id
        -- Through record_data, which is planned once and reads by the primary
        -- key. Written as joins, a new account's lack of statistics had the
        -- planner read all of its records for every page
        cross join lateral (select public.record_data(p_user,
            'pageListEntries', jsonb_build_array(l.local_id, t.url)) as data
            offset 0) e
        cross join lateral (select public.record_data(p_user,
            'pages', to_jsonb(t.url)) as data offset 0) p
        -- A page link names its entry before the server has it
        cross join lateral (select public.record_data(p_user,
            'followedListEntry', jsonb_build_array(t.list_id, t.url)) as data
            offset 0) f
        -- One since taken out of the list is left out
        where e.data is not null
        on conflict do nothing;
    end if;

    for v_note in
        with taken as (
            delete from public.share_backlog
            -- An array, so that the part is picked once. As a subquery it may
            -- be run again for every row, taking more than its limit
            where ctid = any(array(
                select ctid from public.share_backlog
                where user_id = p_user and kind = 'note' limit c_notes
            ))
            returning url
        )
        select distinct url from taken
    loop
        perform public.refresh_shared_note(p_user, v_note);
    end loop;
    return (select count(*) from public.share_backlog where user_id = p_user);
end
$$;
revoke execute on function public.share_some(uuid, int)
    from public, anon, authenticated;

-- Asked again until nothing is left, by whoever has just sent changes. Kept
-- apart from sync_push, so that copying which fails costs no upload. A part
-- which runs out of time can be asked for again, smaller
create function public.share_continue(p_size int default 500) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
    v_user uuid := auth.uid();
begin
    if v_user is null then
        raise exception 'not signed in' using errcode = '28000';
    end if;
    perform 1 from public.sync_state where user_id = v_user for update;
    return public.share_some(v_user, p_size);
end
$$;
revoke execute on function public.share_continue(int) from public, anon;
grant execute on function public.share_continue(int) to authenticated;
