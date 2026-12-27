-- Sharing and replies. See "Sharing and replies" in docs/backend-design.md.
--
-- What a person shares from their own data is copied here by a trigger on
-- records, so one write reaches both. Nobody writes these tables directly, and
-- readers fetch a list or note by its ID through a function, so neither can be
-- listed by others.

create table public.shared_lists (
    id text primary key, -- random, made by the client which shared it
    creator uuid not null references auth.users on delete cascade,
    local_id bigint not null, -- customLists.id in the creator's records
    title text not null,
    description text,
    private boolean not null default false,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (creator, local_id)
);

create table public.shared_list_roles (
    list_id text not null references public.shared_lists on delete cascade,
    user_id uuid not null references auth.users on delete cascade,
    role_id int not null, -- SharedListRoleID in memex-common
    created_at timestamptz not null default now(),
    primary key (list_id, user_id)
);

create table public.shared_list_entries (
    id uuid primary key default gen_random_uuid(),
    list_id text not null references public.shared_lists on delete cascade,
    creator uuid not null references auth.users on delete cascade,
    normalized_url text not null,
    original_url text not null,
    title text,
    created_at timestamptz not null default now()
);
-- A URL can be too long for an index entry
create unique index shared_list_entries_page
    on public.shared_list_entries (list_id, creator, md5(normalized_url));

create table public.shared_annotations (
    id text primary key,
    creator uuid not null references auth.users on delete cascade,
    local_id text not null, -- annotations.url in the creator's records
    normalized_page_url text not null,
    comment text,
    body text,
    selector jsonb,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create unique index shared_annotations_local
    on public.shared_annotations (creator, md5(local_id));

create table public.shared_annotation_list_entries (
    list_id text not null references public.shared_lists on delete cascade,
    annotation_id text not null
        references public.shared_annotations on delete cascade,
    created_at timestamptz not null default now(),
    primary key (list_id, annotation_id)
);

-- No reference to the note or list: unsharing hides a conversation, and sharing
-- again brings it back. A note's owner can also reply while it is private, and
-- those replies join the shared note when there is one
create table public.conversation_replies (
    id uuid primary key default gen_random_uuid(),
    annotation_id text, -- the shared note, once it has been shared
    local_id text not null, -- annotations.url in the note owner's records
    list_id text,
    page_creator uuid not null references auth.users on delete cascade,
    creator uuid not null references auth.users on delete cascade,
    previous_reply uuid references public.conversation_replies
        on delete set null,
    content text not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index conversation_replies_by_note
    on public.conversation_replies (annotation_id, created_at);
create index conversation_replies_by_own_note
    on public.conversation_replies (page_creator, md5(local_id));

alter table public.shared_lists enable row level security;
alter table public.shared_list_roles enable row level security;
alter table public.shared_list_entries enable row level security;
alter table public.shared_annotations enable row level security;
alter table public.shared_annotation_list_entries enable row level security;
alter table public.conversation_replies enable row level security;

revoke all on public.shared_lists, public.shared_list_roles,
    public.shared_list_entries, public.shared_annotations,
    public.shared_annotation_list_entries, public.conversation_replies
    from anon, authenticated;
grant select on public.shared_lists, public.shared_list_roles,
    public.shared_list_entries, public.shared_annotations,
    public.shared_annotation_list_entries, public.conversation_replies
    to authenticated;

-- The person's role on a list: 1000 for its creator, null for none
create function public.list_role(p_list text) returns int
    language sql stable security definer set search_path = '' as $$
    select case
        when l.creator = auth.uid() then 1000
        else (select r.role_id from public.shared_list_roles r
            where r.list_id = l.id and r.user_id = auth.uid())
    end
    from public.shared_lists l where l.id = p_list
$$;

create function public.can_read_list(p_list text) returns boolean
    language sql stable security definer set search_path = '' as $$
    select exists (select 1 from public.shared_lists l
        where l.id = p_list
            and (not l.private or public.list_role(l.id) is not null))
$$;

-- Tables show a person only what is theirs or what they have joined
create policy "read joined" on public.shared_lists for select to authenticated
    using (public.list_role(id) is not null);
create policy "read joined" on public.shared_list_roles for select
    to authenticated
    using (user_id = (select auth.uid()) or public.list_role(list_id) = 1000);
create policy "read joined" on public.shared_list_entries for select
    to authenticated using (public.list_role(list_id) is not null);
create policy "read own" on public.shared_annotations for select
    to authenticated using (creator = (select auth.uid()));
create policy "read joined" on public.shared_annotation_list_entries for select
    to authenticated using (public.list_role(list_id) is not null);
create policy "read own" on public.conversation_replies for select
    to authenticated
    using ((select auth.uid()) in (creator, page_creator));

---- Keeping the shared copy in step with records

create index records_by_list on public.records (user_id, (data ->> 'listId'))
    where collection in ('pageListEntries', 'annotListEntries');
create index records_by_page
    on public.records (user_id, md5(data ->> 'pageUrl'))
    where collection = 'annotations';

create function public.record_data(p_user uuid, p_collection text, p_key jsonb)
returns jsonb
language sql stable security definer set search_path = '' as $$
    select r.data from public.records r
    where r.user_id = p_user and r.collection = p_collection
        and r.key_hash = sha256(convert_to(p_key::text, 'UTF8'))
        and not r.deleted
$$;

create function public.refresh_shared_note(p_user uuid, p_url text)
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
        select 1 from public.shared_lists l
        where l.creator = p_user and public.record_data(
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
        select l.id from public.shared_lists l
        where l.creator = p_user and (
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

create function public.refresh_shared_entry(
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
begin
    select id into v_list from public.shared_lists
        where creator = p_user and local_id = p_list;
    if v_list is null then
        return;
    end if;

    if v_entry is null then
        delete from public.shared_list_entries
            where list_id = v_list and creator = p_user
                and md5(normalized_url) = md5(p_page);
    else
        insert into public.shared_list_entries (
            list_id, creator, normalized_url, original_url, title
        )
        values (
            v_list, p_user, p_page,
            coalesce(v_entry ->> 'fullUrl', v_page ->> 'fullUrl', p_page),
            v_page ->> 'fullTitle'
        )
        on conflict (list_id, creator, md5(normalized_url)) do update set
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

create function public.refresh_shared_list(p_user uuid, p_list bigint)
returns void
language plpgsql security definer set search_path = '' as $$
declare
    v_meta jsonb := public.record_data(
        p_user, 'sharedListMetadata', to_jsonb(p_list));
    v_list jsonb := public.record_data(p_user, 'customLists', to_jsonb(p_list));
    v_id text := v_meta ->> 'remoteId';
    v_new boolean;
    v_item text;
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

    -- A list just shared takes what it already holds
    if v_new then
        for v_item in
            select r.data ->> 'pageUrl' from public.records r
            where r.user_id = p_user and r.collection = 'pageListEntries'
                and r.data ->> 'listId' = p_list::text
        loop
            perform public.refresh_shared_entry(p_user, p_list, v_item);
        end loop;
        for v_item in
            select r.data ->> 'url' from public.records r
            where r.user_id = p_user and r.collection = 'annotListEntries'
                and r.data ->> 'listId' = p_list::text
        loop
            perform public.refresh_shared_note(p_user, v_item);
        end loop;
    end if;
end
$$;

-- Keys are used, as a deleted record has no data
create function public.share_record() returns trigger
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
            select l.local_id from public.shared_lists l
            where l.creator = new.user_id and public.record_data(
                new.user_id, 'pageListEntries',
                jsonb_build_array(l.local_id, v_first)) is not null
        loop
            perform public.refresh_shared_entry(new.user_id, v_list, v_first);
        end loop;
    end if;
    return null;
end
$$;

create trigger share_record after insert or update on public.records
    for each row execute function public.share_record();

revoke execute on function public.record_data(uuid, text, jsonb),
    public.refresh_shared_note(uuid, text),
    public.refresh_shared_entry(uuid, bigint, text),
    public.refresh_shared_list(uuid, bigint),
    public.share_record()
    from public, anon, authenticated;

---- Reading and writing by ID

create function public.get_shared_list(p_list text) returns jsonb
    language sql stable security definer set search_path = '' as $$
    select jsonb_build_object(
        'list', jsonb_build_object(
            'id', l.id, 'creator', l.creator, 'title', l.title,
            'description', l.description, 'updatedAt', l.updated_at),
        'entries', coalesce((
            select jsonb_agg(jsonb_build_object(
                'id', e.id, 'creator', e.creator,
                'normalizedUrl', e.normalized_url,
                'originalUrl', e.original_url, 'title', e.title,
                'createdAt', e.created_at) order by e.created_at)
            from public.shared_list_entries e where e.list_id = l.id
        ), '[]'),
        'notes', coalesce((
            select jsonb_agg(jsonb_build_object(
                'id', a.id, 'creator', a.creator,
                'normalizedPageUrl', a.normalized_page_url,
                'comment', a.comment, 'body', a.body, 'selector', a.selector,
                'createdAt', a.created_at,
                'replyCount', (select count(*)
                    from public.conversation_replies r
                    where r.annotation_id = a.id
                        and (r.list_id is null or r.list_id = l.id))
                ) order by a.created_at)
            from public.shared_annotation_list_entries n
            join public.shared_annotations a on a.id = n.annotation_id
            where n.list_id = l.id
        ), '[]'))
    from public.shared_lists l
    where l.id = p_list and public.can_read_list(l.id)
$$;

-- A shared note can be read by anyone with its link
create function public.get_shared_note(p_note text) returns jsonb
    language sql stable security definer set search_path = '' as $$
    select jsonb_build_object(
        'note', jsonb_build_object(
            'id', a.id, 'creator', a.creator,
            'normalizedPageUrl', a.normalized_page_url,
            'comment', a.comment, 'body', a.body, 'selector', a.selector,
            'createdAt', a.created_at),
        'replies', coalesce((
            select jsonb_agg(jsonb_build_object(
                'id', r.id, 'creator', r.creator, 'listId', r.list_id,
                'previousReply', r.previous_reply, 'content', r.content,
                'createdAt', r.created_at) order by r.created_at)
            from public.conversation_replies r
            where r.annotation_id = a.id
                and (r.list_id is null or public.can_read_list(r.list_id))
        ), '[]'))
    from public.shared_annotations a where a.id = p_note
$$;

-- The reader often needs several note threads at once.
create function public.get_shared_notes(p_notes text[]) returns jsonb
    language sql stable security definer set search_path = '' as $$
    select coalesce(jsonb_agg(found.value order by requested.ordinality), '[]')
    from unnest(p_notes) with ordinality as requested(note_id, ordinality)
    cross join lateral (select public.get_shared_note(requested.note_id)) found(value)
    where found.value is not null
$$;

create function public.add_reply(
    p_note text,
    p_content text,
    p_list text default null,
    p_previous uuid default null
)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
    v_owner uuid;
    v_local text;
    v_id uuid;
begin
    if auth.uid() is null then
        raise exception 'not signed in' using errcode = '28000';
    end if;
    select creator, local_id into v_owner, v_local
        from public.shared_annotations where id = p_note;
    if v_owner is null or (p_list is not null and not (
        public.can_read_list(p_list) and exists (
            select 1 from public.shared_annotation_list_entries
            where list_id = p_list and annotation_id = p_note)))
    then
        raise exception 'note not found' using errcode = 'P0002';
    end if;
    if coalesce(btrim(p_content), '') = '' or length(p_content) > 100000 then
        raise exception 'a reply needs some text, of up to 100000 characters'
            using errcode = '22023';
    end if;

    insert into public.conversation_replies (
        annotation_id, local_id, list_id, page_creator, creator,
        previous_reply, content
    )
    values (
        p_note, v_local, p_list, v_owner, auth.uid(), p_previous, p_content
    )
    returning id into v_id;
    return v_id;
end
$$;

-- On a note of one's own, shared or not
create function public.add_own_reply(p_note_url text, p_content text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
    v_id uuid;
begin
    if public.record_data(auth.uid(), 'annotations', to_jsonb(p_note_url))
        is null
    then
        raise exception 'note not found' using errcode = 'P0002';
    end if;
    if coalesce(btrim(p_content), '') = '' or length(p_content) > 100000 then
        raise exception 'a reply needs some text, of up to 100000 characters'
            using errcode = '22023';
    end if;

    insert into public.conversation_replies (
        annotation_id, local_id, page_creator, creator, content
    )
    values (
        (select id from public.shared_annotations
            where creator = auth.uid() and md5(local_id) = md5(p_note_url)),
        p_note_url, auth.uid(), auth.uid(), p_content
    )
    returning id into v_id;
    return v_id;
end
$$;

create function public.edit_reply(p_reply uuid, p_content text) returns void
    language plpgsql security definer set search_path = '' as $$
begin
    if coalesce(btrim(p_content), '') = '' or length(p_content) > 100000 then
        raise exception 'a reply needs some text, of up to 100000 characters'
            using errcode = '22023';
    end if;
    update public.conversation_replies
        set content = p_content, updated_at = now()
        where id = p_reply and creator = auth.uid();
    if not found then
        raise exception 'reply not found' using errcode = 'P0002';
    end if;
end
$$;

create function public.delete_reply(p_reply uuid) returns void
    language plpgsql security definer set search_path = '' as $$
begin
    delete from public.conversation_replies
        where id = p_reply and creator = auth.uid();
    if not found then
        raise exception 'reply not found' using errcode = 'P0002';
    end if;
end
$$;

-- For members. The owner's own entries come from their records
create function public.add_list_entry(
    p_list text,
    p_normalized_url text,
    p_original_url text,
    p_title text default null
)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
    v_role int := public.list_role(p_list);
    v_id uuid;
begin
    if coalesce(v_role, 0) < 400 or v_role = 1000 then
        raise exception 'not a member who can add' using errcode = '42501';
    end if;
    insert into public.shared_list_entries (
        list_id, creator, normalized_url, original_url, title
    )
    values (p_list, auth.uid(), p_normalized_url, p_original_url, p_title)
    on conflict (list_id, creator, md5(normalized_url)) do update set
        original_url = excluded.original_url,
        title = excluded.title
    returning id into v_id;
    return v_id;
end
$$;

revoke execute on function public.get_shared_list(text),
    public.get_shared_note(text),
    public.get_shared_notes(text[]),
    public.add_reply(text, text, text, uuid),
    public.add_own_reply(text, text),
    public.edit_reply(uuid, text),
    public.delete_reply(uuid),
    public.add_list_entry(text, text, text, text),
    public.list_role(text),
    public.can_read_list(text)
    from public, anon;
grant execute on function public.get_shared_list(text),
    public.get_shared_note(text),
    public.get_shared_notes(text[])
    to anon, authenticated;
grant execute on function public.add_reply(text, text, text, uuid),
    public.add_own_reply(text, text),
    public.edit_reply(uuid, text),
    public.delete_reply(uuid),
    public.add_list_entry(text, text, text, text),
    public.list_role(text),
    public.can_read_list(text)
    to authenticated;

---- What was shared before this existed

select public.refresh_shared_list(user_id, (key #>> '{}')::bigint)
from public.records
where collection = 'sharedListMetadata' and not deleted
    and key #>> '{}' ~ '^\d{1,18}$';

select public.refresh_shared_note(user_id, key #>> '{}')
from public.records
where collection = 'sharedAnnotationMetadata' and not deleted;
