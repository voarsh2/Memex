-- Deleting a user removes their records, but not their stored files. Files can
-- only be removed through the storage service, so the database asks the
-- cleanup-files function to do it.
create extension if not exists pg_net;

create function public.ownerless_files() returns setof text
    language sql stable security definer set search_path = '' as $$
    select o.name from storage.objects o
    where o.bucket_id = 'media'
        and not exists (select 1 from auth.users u
            where u.id::text = (storage.foldername(o.name))[1])
    limit 1000
$$;
revoke all on function public.ownerless_files() from public, anon, authenticated;
grant execute on function public.ownerless_files() to service_role;

-- The address is that of the usual Docker setup. Where it differs, store the
-- function's address in Vault under the name cleanup_files_url
create function public.request_file_cleanup() returns trigger
    language plpgsql security definer set search_path = '' as $$
begin
    -- Sent once the deletion is committed
    perform net.http_post(
        url := coalesce(
            (select decrypted_secret from vault.decrypted_secrets
                where name = 'cleanup_files_url'),
            'http://kong:8000/functions/v1/cleanup-files'),
        timeout_milliseconds := 30000);
    return null;
end
$$;

create trigger request_file_cleanup after delete on auth.users
    for each statement execute function public.request_file_cleanup();
