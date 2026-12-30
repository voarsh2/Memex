-- The latest text of each indexed page. It travels apart from the page record,
-- so that a device which has trimmed its text cannot upload nothing over it.

create table public.page_texts (
    user_id uuid not null references auth.users on delete cascade,
    url_hash bytea not null, -- a URL can be too long for an index entry
    page_url text not null, -- normalised, as the key of the page record
    text text not null check (text <> ''),
    updated_at timestamptz not null default now(),
    primary key (user_id, url_hash)
);

alter table public.page_texts enable row level security;
revoke all on public.page_texts from anon, authenticated;
grant select on public.page_texts to authenticated;
create policy "read own" on public.page_texts for select to authenticated
    using (user_id = (select auth.uid()));

-- Takes [{ "url": ..., "text": ... }]. Entries without text change nothing.
create function public.sync_push_texts(p_texts jsonb)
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
    if jsonb_typeof(p_texts) is distinct from 'array'
        or jsonb_array_length(p_texts) > 1000 then
        raise exception 'texts must be an array of at most 1000'
            using errcode = '22023';
    end if;

    insert into public.page_texts (user_id, url_hash, page_url, text)
    select distinct on (value ->> 'url')
        v_user,
        sha256(convert_to(value ->> 'url', 'UTF8')),
        value ->> 'url',
        value ->> 'text'
    from jsonb_array_elements(p_texts) with ordinality as item(value, position)
    where jsonb_typeof(value) = 'object'
        and jsonb_typeof(value -> 'url') = 'string'
        and jsonb_typeof(value -> 'text') = 'string'
        and value ->> 'url' <> '' and value ->> 'text' <> ''
    order by value ->> 'url', position desc
    on conflict (user_id, url_hash) do update
        set text = excluded.text, updated_at = now();
end;
$$;

revoke execute on function public.sync_push_texts(jsonb) from public, anon;
grant execute on function public.sync_push_texts(jsonb) to authenticated;

-- Deleting a page takes its text with it, so search cannot bring it back
create function public.forget_deleted_page_text()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    delete from public.page_texts
    where user_id = new.user_id
        and url_hash = sha256(convert_to(new.key #>> '{}', 'UTF8'));
    return null;
end;
$$;

revoke execute on function public.forget_deleted_page_text()
    from public, anon, authenticated;

create trigger forget_deleted_page_text
    after insert or update on public.records
    for each row
    when (new.collection = 'pages' and new.deleted)
    execute function public.forget_deleted_page_text();
