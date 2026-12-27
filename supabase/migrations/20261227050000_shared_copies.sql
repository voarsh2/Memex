-- Whether those who can open a list may see the copies its owner saved of its
-- pages: the full snapshot, or else the page's HTML. Off until the owner says,
-- as a copy can hold what was seen while signed in to a site. Unsharing a list
-- forgets it

alter table public.shared_lists
    add column shows_copies boolean not null default false;

create function public.set_list_shows_copies(p_list text, p_on boolean)
returns void
language sql security definer set search_path = '' as $$
    update public.shared_lists set shows_copies = p_on
    where id = p_list and creator = auth.uid()
$$;

-- Null for a list which is not one's own
create function public.get_list_shows_copies(p_list text) returns boolean
language sql stable security definer set search_path = '' as $$
    select shows_copies from public.shared_lists
    where id = p_list and creator = auth.uid()
$$;

-- Where the copy of a page which a list shows is: the owner's newest snapshot
-- of it, else its HTML. Null if there is neither. Only the owner's own folder
-- counts, as a version names its own file
--
-- No policy opens these files: one would also let anyone list them. The
-- shared-copy function asks here, then signs a link to the one file
create function public.get_shared_copy(p_list text, p_url text) returns jsonb
language sql stable security definer set search_path = '' as $$
    select jsonb_build_object('path', o.name, 'archive', c.archive)
    from public.shared_lists l
    cross join lateral (
        select v.archive_path as path, true as archive, v.captured_at
        from public.page_versions v
        where v.user_id = l.creator and v.page_url = p_url
        union all
        select l.creator::text || '/htmlBody/'
            || encode(sha256(convert_to(p_url, 'UTF8')), 'hex'), false, null
    ) c
    join storage.objects o on o.bucket_id = 'media' and o.name = c.path
        and split_part(o.name, '/', 1) = l.creator::text
    where l.id = p_list and l.shows_copies and public.can_read_list(l.id)
        -- A page someone else added is not the owner's to show
        and exists (select 1 from public.shared_list_entries e
            where e.list_id = l.id and e.creator = l.creator
                and e.normalized_url = p_url)
    order by c.archive desc, c.captured_at desc
    limit 1
$$;

revoke execute on function public.set_list_shows_copies(text, boolean),
    public.get_list_shows_copies(text),
    public.get_shared_copy(text, text)
    from public, anon, authenticated;
grant execute on function public.set_list_shows_copies(text, boolean),
    public.get_list_shows_copies(text)
    to authenticated;
grant execute on function public.get_shared_copy(text, text)
    to anon, authenticated;
