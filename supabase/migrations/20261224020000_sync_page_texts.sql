-- The text of pages being downloaded. A function rather than a table query,
-- because a list of URLs can be too long for a request address.
create function public.sync_page_texts(p_urls jsonb)
returns table (page_url text, text text)
language sql
stable
security invoker
set search_path = ''
as $$
    select t.page_url, t.text
    from jsonb_array_elements_text(p_urls) as wanted(url)
    join public.page_texts t
        on t.user_id = (select auth.uid())
        and t.url_hash = sha256(convert_to(wanted.url, 'UTF8'));
$$;

revoke execute on function public.sync_page_texts(jsonb) from public, anon;
grant execute on function public.sync_page_texts(jsonb) to authenticated;
