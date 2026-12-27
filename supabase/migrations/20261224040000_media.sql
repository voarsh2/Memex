-- Saved page content, site icons and PDF files. Each person's files are kept
-- under a folder named after them, which only they can use.
-- The chart's Storage API schema has no legacy `public` column; buckets are
-- private by default unless explicitly exposed by the Storage service.
insert into storage.buckets (id, name)
values ('media', 'media')
on conflict (id) do nothing;

create policy "media: read own" on storage.objects for select to authenticated
    using (bucket_id = 'media'
        and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "media: add own" on storage.objects for insert to authenticated
    with check (bucket_id = 'media'
        and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "media: replace own" on storage.objects for update to authenticated
    using (bucket_id = 'media'
        and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "media: delete own" on storage.objects for delete to authenticated
    using (bucket_id = 'media'
        and (storage.foldername(name))[1] = (select auth.uid())::text);
