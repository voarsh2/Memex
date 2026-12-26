-- A page as it looked when someone saved or annotated it. The archive itself is
-- a file in the media bucket. A version never changes once it is here.

create table public.page_versions (
    user_id uuid not null default auth.uid()
        references auth.users on delete cascade,
    id uuid not null, -- from the page's URL and a hash of its text
    page_url text not null, -- normalised, as the key of the page record
    text_hash text not null,
    captured_at timestamptz not null,
    title text not null default '',
    text text not null default '',
    archive_path text not null,
    archive_format text not null,
    archive_bytes bigint not null,
    primary key (user_id, id)
);

-- A hash index, as a URL can be too long for an ordinary one
create index page_versions_by_page
    on public.page_versions using hash (page_url);

alter table public.page_versions enable row level security;
revoke all on public.page_versions from anon, authenticated;
grant select, insert, delete on public.page_versions to authenticated;

create policy "read own" on public.page_versions for select to authenticated
    using (user_id = (select auth.uid()));
create policy "add own" on public.page_versions for insert to authenticated
    with check (user_id = (select auth.uid()));
create policy "delete own" on public.page_versions for delete to authenticated
    using (user_id = (select auth.uid()));
