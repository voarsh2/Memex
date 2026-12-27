-- What others see of an account: the name and profile its owner chooses to set.
-- Nothing is taken from the account itself, so no address becomes public

create table public.profiles (
    user_id uuid primary key references auth.users (id) on delete cascade,
    display_name text check (length(display_name) <= 100),
    public jsonb not null default '{}'
        check (pg_column_size(public) <= 20000),
    updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
create policy own_profile on public.profiles
    for select to authenticated using (user_id = (select auth.uid()));

-- By ID only, so that the accounts cannot be listed. Open to anyone, as who
-- wrote a shared note is
create function public.get_profile(p_user text) returns jsonb
language sql stable security definer set search_path = '' as $$
    select jsonb_build_object(
        'displayName', display_name, 'public', public
    )
    from public.profiles where user_id::text = p_user
$$;

-- What is null is left as it was
create function public.set_profile(p_display_name text, p_public jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
begin
    if auth.uid() is null then
        raise exception 'sign in to set a profile' using errcode = '42501';
    end if;
    insert into public.profiles as p (user_id, display_name, public)
    values (auth.uid(), p_display_name, coalesce(p_public, '{}'))
    on conflict (user_id) do update set
        display_name = coalesce(p_display_name, p.display_name),
        public = p.public || coalesce(p_public, '{}'),
        updated_at = now();
end
$$;

revoke execute on function public.get_profile(text),
    public.set_profile(text, jsonb) from public, anon;
grant execute on function public.get_profile(text) to anon, authenticated;
grant execute on function public.set_profile(text, jsonb) to authenticated;
