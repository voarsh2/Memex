-- The apps ask for what a list just shared holds to be copied, a part at a
-- time. Where they stop asking, as when the browser is closed, the server does
-- the rest, so that no list stays partly filled
create extension if not exists pg_cron;

-- A commit after each part, so that nobody waits on another's copying. Hence
-- neither "security definer" nor "set search_path", which forbid one
create procedure public.finish_sharing()
language plpgsql as $$
declare
    -- Done before the next run is due
    v_until timestamptz := clock_timestamp() + interval '50 seconds';
    v_failed uuid[] := '{}';
    v_user uuid;
begin
    while clock_timestamp() < v_until loop
        -- One whose changes are being saved or copied now is left for later
        select s.user_id into v_user from public.sync_state s
        where s.user_id <> all(v_failed)
            and exists (select 1 from public.share_backlog b
                where b.user_id = s.user_id)
        limit 1
        for update skip locked;
        exit when v_user is null;

        begin
            perform public.share_some(v_user, 500);
        exception when others then
            -- One person's bad record must not stop everyone else's
            raise warning 'could not copy what % shared: %', v_user, sqlerrm;
            v_failed := v_failed || v_user;
        end;
        commit;
    end loop;
end
$$;
revoke execute on procedure public.finish_sharing()
    from public, anon, authenticated;

select cron.schedule(
    'finish-sharing', '* * * * *', 'call public.finish_sharing()');

-- Each run is noted, which unchecked is over 500,000 rows a year
select cron.schedule('trim-finish-sharing-history', '0 3 * * *', $$
    delete from cron.job_run_details
    where jobid in (select jobid from cron.job where jobname = 'finish-sharing')
        and end_time < now() - interval '1 day'
$$);
