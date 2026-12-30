-- Search over what is already stored: the words are indexed beside the rows
-- which hold them, so there is nothing to fill or keep in step.

create extension if not exists pg_trgm with schema extensions;

-- A tsvector holds at most 1MB, so very long texts are searched at their start
alter table public.page_texts add column terms tsvector
    generated always as (to_tsvector('english', left(text, 300000))) stored;
create index page_texts_terms on public.page_texts using gin (terms);

alter table public.records add column terms tsvector generated always as (
    case collection
        when 'pages' then to_tsvector(
            'english',
            coalesce(data ->> 'fullTitle', '') || ' ' || regexp_replace(
                coalesce(data ->> 'url', ''), '[^[:alnum:]]+', ' ', 'g'
            )
        )
        when 'annotations' then to_tsvector(
            'english',
            left(
                coalesce(data ->> 'comment', '') || ' '
                    || coalesce(data ->> 'body', ''),
                300000
            )
        )
    end
) stored;
create index records_terms on public.records using gin (terms);

alter table public.page_versions add column terms tsvector
    generated always as (to_tsvector('english', left(text, 300000))) stored;
create index page_versions_terms on public.page_versions using gin (terms);

-- The addresses of the pages which have every word of the query, each in the
-- title, address, notes or text. "Quoted words" are looked for together.
-- An array, as rows would be cut off at the server's limit.
create function public.search_pages(p_query text)
returns text[]
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
    v_user uuid := auth.uid();
    v_match text[];
    v_word text;
    v_parts text;
    v_terms tsquery;
    v_like text;
    v_found text[];
    v_all text[];
begin
    for v_match in
        select regexp_matches(left(p_query, 500), '"([^"]+)"|([^\s"]+)', 'g')
        limit 20
    loop
        v_word := coalesce(v_match[1], v_match[2]);
        v_parts := trim(regexp_replace(v_word, '[^[:alnum:]]+', ' ', 'g'));
        v_terms := case
            when v_match[1] is not null
                then phraseto_tsquery('english', v_word)
            when v_parts <> ''
                -- The start of a word is enough
                then to_tsquery(
                    'english', replace(v_parts, ' ', ':* & ') || ':*'
                )
        end;

        -- Chinese, Japanese and Korean are not split into words by Postgres,
        -- and words like "the" are not indexed: those are looked for as text
        if v_word ~ '[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]'
            or coalesce(numnode(v_terms), 0) = 0
        then
            v_like := '%' || regexp_replace(v_word, '([\\%_])', '\\\1', 'g')
                || '%';
            v_found := array(
                select coalesce(r.data ->> 'pageUrl', r.data ->> 'url')
                from public.records r
                where r.user_id = v_user
                    and r.collection in ('pages', 'annotations')
                    and concat_ws(
                        ' ', r.data ->> 'fullTitle', r.data ->> 'url',
                        r.data ->> 'comment', r.data ->> 'body'
                    ) ilike v_like
                union
                select t.page_url from public.page_texts t
                where t.user_id = v_user and t.text ilike v_like
                union
                select v.page_url from public.page_versions v
                where v.user_id = v_user and v.text ilike v_like
            );
        else
            v_found := array(
                select case r.collection
                    when 'pages' then r.data ->> 'url'
                    else r.data ->> 'pageUrl'
                end
                from public.records r
                where r.user_id = v_user and r.terms @@ v_terms
                union
                select t.page_url from public.page_texts t
                where t.user_id = v_user and t.terms @@ v_terms
                union
                select v.page_url from public.page_versions v
                where v.user_id = v_user and v.terms @@ v_terms
            );
            -- Nothing has the word, so it may be mistyped. Only titles and
            -- addresses are compared, which are short enough to read through
            if cardinality(v_found) = 0 and length(v_word) >= 4 then
                v_found := array(
                    select r.data ->> 'url' from public.records r
                    where r.user_id = v_user
                        and r.collection = 'pages'
                        and extensions.word_similarity(
                            v_word,
                            concat_ws(
                                ' ', r.data ->> 'fullTitle', r.data ->> 'url'
                            )
                        ) >= 0.5
                );
            end if;
        end if;

        v_all := case
            when v_all is null then v_found
            else array(select unnest(v_all) intersect select unnest(v_found))
        end;
    end loop;

    return coalesce(v_all, '{}');
end;
$$;

revoke execute on function public.search_pages(text) from public, anon;
grant execute on function public.search_pages(text) to authenticated;

-- Semantic search, page-copy notifications, and background embeddings.
-- Kept in this same feature migration so the pending dev database can be
-- recreated from one reviewed schema change.

-- Search by meaning. The "embed" function turns page texts into vectors and the
-- "search" function compares a query with them. Without an embeddings endpoint
-- the tables here stay empty.

create extension if not exists vector with schema extensions;

-- One vector for each part of a page's text. No size is given, so that any
-- model can be used; only those of one model are ever compared
create table public.page_chunks (
    user_id uuid not null,
    url_hash bytea not null,
    model text not null,
    position int not null,
    embedding extensions.halfvec not null,
    primary key (user_id, url_hash, model, position),
    foreign key (user_id, url_hash) references public.page_texts
        on delete cascade
);
alter table public.page_chunks enable row level security;
revoke all on public.page_chunks from anon, authenticated;
grant select on public.page_chunks to authenticated;
create policy "read own" on public.page_chunks for select to authenticated
    using (user_id = (select auth.uid()));

-- Vectors of text which has changed would find the page for what it once said
create function public.forget_page_chunks() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
    delete from public.page_chunks
    where user_id = new.user_id and url_hash = new.url_hash;
    return null;
end
$$;
revoke execute on function public.forget_page_chunks()
    from public, anon, authenticated;
create trigger forget_page_chunks after update on public.page_texts
    for each row when (old.text is distinct from new.text)
    execute function public.forget_page_chunks();

-- One run embeds at a time, so that runs do not pile up on an endpoint which
-- may be a small computer
create table public.embed_lease (
    holder uuid,
    until timestamptz not null
);
insert into public.embed_lease (until) values ('-infinity');
alter table public.embed_lease enable row level security;
revoke all on public.embed_lease from anon, authenticated;

-- Takes the lease, or keeps it for longer. False while another run holds it
create function public.claim_embedding(p_holder uuid) returns boolean
language sql security definer set search_path = '' as $$
    with claimed as (
        update public.embed_lease
        set holder = p_holder, until = now() + interval '3 minutes'
        where until < now() or holder = p_holder
        returning 1
    )
    select exists (select 1 from claimed);
$$;

create function public.release_embedding(p_holder uuid) returns void
language sql security definer set search_path = '' as $$
    update public.embed_lease set holder = null, until = '-infinity'
    where holder = p_holder;
$$;

revoke execute on function public.claim_embedding(uuid),
    public.release_embedding(uuid)
    from public, anon, authenticated;
grant execute on function public.claim_embedding(uuid),
    public.release_embedding(uuid)
    to service_role;

-- One's own pages nearest in meaning, the nearest first
create function public.pages_near(
    p_model text,
    p_embedding text,
    p_limit int default 20
) returns table (page_url text, distance float8)
language sql stable security invoker set search_path = '' as $$
    -- Read once: converted beside each vector, it took most of the time
    with query as materialized (
        select p_embedding::extensions.halfvec as vector
    )
    select t.page_url, n.distance
    from (
        select c.url_hash, min(
            c.embedding operator(extensions.<=>)
                (select vector from query)
        ) as distance
        from public.page_chunks c
        where c.user_id = (select auth.uid()) and c.model = p_model
        group by c.url_hash
        order by distance
        limit least(p_limit, 100)
    ) n
    join public.page_texts t
        on t.user_id = (select auth.uid()) and t.url_hash = n.url_hash
    order by n.distance;
$$;
revoke execute on function public.pages_near(text, text, int)
    from public, anon;
grant execute on function public.pages_near(text, text, int) to authenticated;

-- Asks for new text to be embedded as it arrives. The address is that of the
-- usual Docker setup. Where it differs, store the function's address in Vault
-- under the name embed_url
create function public.request_embedding() returns void
language plpgsql security definer set search_path = '' as $$
begin
    -- Sent once the change is committed
    perform net.http_post(
        url := coalesce(
            (select decrypted_secret from vault.decrypted_secrets
                where name = 'embed_url'),
            'http://kong:8000/functions/v1/embed'),
        headers := jsonb_build_object(
            'x-memex-embed-token',
            (select decrypted_secret from vault.decrypted_secrets
                where name = 'embed_token')),
        timeout_milliseconds := 5000);
end
$$;
revoke execute on function public.request_embedding()
    from public, anon, authenticated;

create function public.embed_new_texts() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
    perform public.request_embedding();
    return null;
end
$$;
revoke execute on function public.embed_new_texts()
    from public, anon, authenticated;
create trigger embed_new_texts after insert or update on public.page_texts
    for each statement execute function public.embed_new_texts();

-- For what is left over: an endpoint which was off, or more than one run does
select cron.schedule(
    'embed-leftovers', '* * * * *', 'select public.request_embedding()');
select cron.schedule('trim-embed-history', '30 3 * * *', $$
    delete from cron.job_run_details
    where jobid in (select jobid from cron.job where jobname = 'embed-leftovers')
        and end_time < now() - interval '1 day'
$$);


-- Finding what is left to embed read every text, each minute. A page whose
-- parts all have vectors is now marked, and only the others are looked at

alter table public.page_texts add column embedded_model text;
create index page_texts_embedded on public.page_texts (embedded_model);

-- Marking a page is not new text
drop trigger embed_new_texts on public.page_texts;
create trigger embed_new_texts
    after insert or update of text on public.page_texts
    for each statement execute function public.embed_new_texts();

create function public.unmark_embedded() returns trigger
language plpgsql set search_path = '' as $$
begin
    new.embedded_model := null;
    return new;
end
$$;
revoke execute on function public.unmark_embedded()
    from public, anon, authenticated;
create trigger unmark_embedded before update of text on public.page_texts
    for each row when (old.text is distinct from new.text)
    execute function public.unmark_embedded();

create function public.page_parts(p_text text) returns int
language sql immutable set search_path = '' as $$
    select least(40, greatest(1,
        ceil((char_length(p_text) - 200) / 1300.0)))::int;
$$;
revoke execute on function public.page_parts(text)
    from public, anon, authenticated;

update public.page_texts t set embedded_model = c.model
from (
    select user_id, url_hash, model, count(*) as parts
    from public.page_chunks
    group by user_id, url_hash, model
) c
where c.user_id = t.user_id and c.url_hash = t.url_hash
    and c.parts >= public.page_parts(t.text);

create or replace function public.chunks_to_embed(
    p_model text,
    p_limit int default 2
)
returns table (
    user_id uuid,
    url_hash text,
    updated_at timestamptz,
    "position" int,
    chunk text
)
language sql volatile security definer set search_path = '' as $$
    with page as (
        select t.user_id, t.url_hash, t.updated_at, t.text,
            public.page_parts(t.text) as parts
        from public.page_texts t
        -- Written as ranges, so that the index answers it
        where (
                t.embedded_model is null
                or t.embedded_model < p_model
                or t.embedded_model > p_model
            )
            and t.text ~ '\S'
        -- So that one which keeps failing does not stand before the rest
        order by random()
        limit 1
    )
    select page.user_id, encode(page.url_hash, 'hex'), page.updated_at, i,
        substr(page.text, i * 1300 + 1, 1500)
    from page cross join lateral generate_series(0, page.parts - 1) as i
    where not exists (
        select 1 from public.page_chunks c
        where c.user_id = page.user_id and c.url_hash = page.url_hash
            and c.model = p_model and c.position = i
    )
    order by i
    limit p_limit;
$$;

create or replace function public.save_page_chunks(
    p_user uuid,
    p_url_hash text,
    p_updated_at timestamptz,
    p_model text,
    p_chunks jsonb
) returns void
language sql security definer set search_path = '' as $$
    insert into public.page_chunks
        (user_id, url_hash, model, position, embedding)
    select t.user_id, t.url_hash, p_model, (e.chunk ->> 'position')::int,
        (e.chunk ->> 'embedding')::extensions.halfvec
    from public.page_texts t, jsonb_array_elements(p_chunks) as e(chunk)
    where t.user_id = p_user and t.url_hash = decode(p_url_hash, 'hex')
        -- Not if the text changed while it was being embedded
        and t.updated_at = p_updated_at
    on conflict do nothing;

    update public.page_texts t set embedded_model = p_model
    where t.user_id = p_user and t.url_hash = decode(p_url_hash, 'hex')
        and public.page_parts(t.text) <= (
            select count(*) from public.page_chunks c
            where c.user_id = t.user_id and c.url_hash = t.url_hash
                and c.model = p_model
        );

    -- Those of a model used before would never be made again if it came back
    delete from public.page_chunks c
    using public.page_texts t
    where c.user_id = p_user and c.url_hash = decode(p_url_hash, 'hex')
        and t.user_id = c.user_id and t.url_hash = c.url_hash
        and t.embedded_model = p_model and c.model <> p_model;
$$;

revoke execute on function
    public.chunks_to_embed(text, int),
    public.save_page_chunks(uuid, text, timestamptz, text, jsonb)
    from public, anon, authenticated;
grant execute on function
    public.chunks_to_embed(text, int),
    public.save_page_chunks(uuid, text, timestamptz, text, jsonb)
    to service_role;


-- A device is told of new page copies, so that it can fetch their text
alter publication supabase_realtime add table public.page_versions;


-- What changed since the copy before, where the user's AI model said that it
-- matters. Written when the copy is added
alter table public.page_versions add column change_note text;


-- True when a copy holds a change its page is watched for
alter table public.page_versions add column alert boolean;


-- A device drops its text of a copy only if the copy was deleted. One which a
-- reset or restored server, or another account, never had is kept.
create table public.page_version_deletions (
    user_id uuid not null references auth.users on delete cascade,
    id uuid not null,
    primary key (user_id, id)
);
-- Tombstones are intentionally retained: clients may be offline across resets
-- and need deletion evidence later. Monitor this table and introduce a
-- per-device acknowledgement watermark before adding cleanup.
alter publication supabase_realtime add table public.page_version_deletions;
alter table public.page_version_deletions enable row level security;
revoke all on public.page_version_deletions from anon, authenticated;
grant select on public.page_version_deletions to authenticated;
create policy "read own" on public.page_version_deletions
    for select to authenticated using (user_id = (select auth.uid()));

create function public.record_page_version_deletion() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
    -- Not while the account itself is being deleted
    insert into public.page_version_deletions (user_id, id)
    select old.user_id, old.id
    where exists (select 1 from auth.users u where u.id = old.user_id)
    on conflict do nothing;
    return null;
end
$$;
revoke execute on function public.record_page_version_deletion()
    from public, anon, authenticated;
create trigger record_page_version_deletion
    after delete on public.page_versions
    for each row execute function public.record_page_version_deletion();
