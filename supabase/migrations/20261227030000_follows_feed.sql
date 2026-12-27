-- Following shared lists, and hearing of what is new: replies to one's notes,
-- and pages and notes added to lists one follows or owns

create table public.list_follows (
    user_id uuid not null references auth.users on delete cascade,
    -- No reference: a list which is unshared and shared again keeps followers
    list_id text not null,
    created_at timestamptz not null default now(),
    primary key (user_id, list_id)
);
create index list_follows_by_list on public.list_follows (list_id);

-- One row for each person, which their devices watch, so that none of them has
-- to keep asking
create table public.feed_state (
    user_id uuid primary key references auth.users on delete cascade,
    activity_at timestamptz, -- something new for them to read
    lists_at timestamptz, -- what they follow, or what it holds, changed
    seen_at timestamptz -- when they last looked at the feed
);

alter table public.list_follows enable row level security;
alter table public.feed_state enable row level security;
revoke all on public.list_follows, public.feed_state from anon, authenticated;
grant select on public.list_follows, public.feed_state to authenticated;
create policy own_follows on public.list_follows
    for select to authenticated using (user_id = (select auth.uid()));
create policy own_feed on public.feed_state
    for select to authenticated using (user_id = (select auth.uid()));
alter publication supabase_realtime add table public.feed_state;

create function public.touch_feed(
    p_user uuid, p_activity boolean, p_lists boolean
) returns void
language sql security definer set search_path = '' as $$
    insert into public.feed_state as s (user_id, activity_at, lists_at)
    values (
        p_user,
        case when p_activity then clock_timestamp() end,
        case when p_lists then clock_timestamp() end
    )
    on conflict (user_id) do update set
        activity_at = coalesce(excluded.activity_at, s.activity_at),
        lists_at = coalesce(excluded.lists_at, s.lists_at)
$$;

create function public.notify_list(p_list text, p_actor uuid) returns void
language sql security definer set search_path = '' as $$
    select public.touch_feed(u.id, true, true)
    from (
        select f.user_id as id from public.list_follows f
            where f.list_id = p_list
        union
        select l.creator from public.shared_lists l where l.id = p_list
    ) u
    where u.id <> p_actor
$$;

create function public.on_list_entry() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
    perform public.notify_list(new.list_id, new.creator);
    return null;
end
$$;
create trigger notify after insert on public.shared_list_entries
    for each row execute function public.on_list_entry();

create function public.on_list_note() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
    perform public.notify_list(new.list_id, a.creator)
        from public.shared_annotations a where a.id = new.annotation_id;
    return null;
end
$$;
create trigger notify after insert on public.shared_annotation_list_entries
    for each row execute function public.on_list_note();

-- The note's owner, and those who have replied to it before
create function public.on_reply() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
    perform public.touch_feed(u.id, true, false)
    from (
        select new.page_creator as id
        union
        select r.creator from public.conversation_replies r
            where r.annotation_id = new.annotation_id
    ) u
    where u.id <> new.creator;
    return null;
end
$$;
create trigger notify after insert on public.conversation_replies
    for each row execute function public.on_reply();

create function public.follow_list(p_list text, p_follow boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
    if auth.uid() is null then
        raise exception 'sign in to follow' using errcode = '42501';
    end if;
    if p_follow then
        if not public.can_read_list(p_list) then
            raise exception 'list not found' using errcode = 'P0002';
        end if;
        insert into public.list_follows (user_id, list_id)
        values (auth.uid(), p_list) on conflict do nothing;
    else
        delete from public.list_follows
            where user_id = auth.uid() and list_id = p_list;
    end if;
    perform public.touch_feed(auth.uid(), false, true);
end
$$;

create function public.get_followed_lists() returns jsonb
language sql stable security definer set search_path = '' as $$
    select coalesce(jsonb_agg(jsonb_build_object(
        'id', l.id, 'creator', l.creator, 'title', l.title,
        'description', l.description, 'createdAt', l.created_at,
        'updatedAt', l.updated_at) order by l.title), '[]')
    from public.list_follows f
    join public.shared_lists l on l.id = f.list_id
    where f.user_id = auth.uid() and public.can_read_list(l.id)
$$;

-- What others did, newest first
create function public.get_feed(p_limit int, p_offset int) returns jsonb
language sql stable security definer set search_path = '' as $$
    with watched as (
        -- Followed lists from when they were followed, and one's own
        select l.id, l.title, l.creator,
            case when l.creator = auth.uid() then '-infinity'::timestamptz
                else f.created_at end as since
        from public.shared_lists l
        left join public.list_follows f
            on f.list_id = l.id and f.user_id = auth.uid()
        where (l.creator = auth.uid() or f.user_id is not null)
            and public.can_read_list(l.id)
    ), events as (
        select e.created_at as at, jsonb_build_object(
            'type', 'entry', 'actor', e.creator,
            'list', jsonb_build_object(
                'id', w.id, 'title', w.title, 'creator', w.creator),
            'entry', jsonb_build_object(
                'id', e.id, 'normalizedUrl', e.normalized_url,
                'originalUrl', e.original_url, 'title', e.title)) as event
        from public.shared_list_entries e
        join watched w on w.id = e.list_id
        where e.creator <> auth.uid() and e.created_at >= w.since

        union all
        select n.created_at, jsonb_build_object(
            'type', 'note', 'actor', a.creator,
            'list', jsonb_build_object(
                'id', w.id, 'title', w.title, 'creator', w.creator),
            'entry', (
                select jsonb_build_object(
                    'id', e.id, 'normalizedUrl', e.normalized_url,
                    'originalUrl', e.original_url, 'title', e.title)
                from public.shared_list_entries e
                where e.list_id = w.id
                    and md5(e.normalized_url) = md5(a.normalized_page_url)
                limit 1),
            'note', jsonb_build_object(
                'id', a.id, 'creator', a.creator,
                'normalizedPageUrl', a.normalized_page_url,
                'comment', a.comment, 'body', a.body))
        from public.shared_annotation_list_entries n
        join watched w on w.id = n.list_id
        join public.shared_annotations a on a.id = n.annotation_id
        where a.creator <> auth.uid() and n.created_at >= w.since

        union all
        select r.created_at, jsonb_build_object(
            'type', 'reply', 'actor', r.creator,
            'list', (select jsonb_build_object(
                    'id', l.id, 'title', l.title, 'creator', l.creator)
                from public.shared_lists l where l.id = r.list_id),
            'entry', (
                select jsonb_build_object(
                    'id', e.id, 'normalizedUrl', e.normalized_url,
                    'originalUrl', e.original_url, 'title', e.title)
                from public.shared_list_entries e
                where e.list_id = r.list_id
                    and md5(e.normalized_url) = md5(a.normalized_page_url)
                limit 1),
            'note', jsonb_build_object(
                'id', a.id, 'creator', a.creator,
                'normalizedPageUrl', a.normalized_page_url,
                'comment', a.comment, 'body', a.body),
            'reply', jsonb_build_object(
                'id', r.id, 'content', r.content))
        from public.conversation_replies r
        join public.shared_annotations a on a.id = r.annotation_id
        where r.creator <> auth.uid()
            and (r.list_id is null or public.can_read_list(r.list_id))
            and (
                r.page_creator = auth.uid()
                or exists (select 1 from public.conversation_replies mine
                    where mine.annotation_id = r.annotation_id
                        and mine.creator = auth.uid())
            )
    )
    select coalesce(jsonb_agg(
        page.event || jsonb_build_object('at', page.at) order by page.at desc
    ), '[]')
    from (
        select * from events order by at desc
        limit least(p_limit, 200) offset p_offset
    ) page
$$;

create function public.set_feed_seen(p_at timestamptz) returns void
language sql security definer set search_path = '' as $$
    insert into public.feed_state (user_id, seen_at)
    select auth.uid(), p_at where auth.uid() is not null
    on conflict (user_id) do update set seen_at = excluded.seen_at
$$;

revoke execute on function public.touch_feed(uuid, boolean, boolean),
    public.notify_list(text, uuid),
    public.on_list_entry(),
    public.on_list_note(),
    public.on_reply()
    from public, anon, authenticated;
revoke execute on function public.follow_list(text, boolean),
    public.get_followed_lists(),
    public.get_feed(int, int),
    public.set_feed_seen(timestamptz)
    from public, anon;
grant execute on function public.follow_list(text, boolean),
    public.get_followed_lists(),
    public.get_feed(int, int),
    public.set_feed_seen(timestamptz)
    to authenticated;
