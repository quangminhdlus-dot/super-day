alter table public.calendar_events
  add column reminder_version uuid not null default gen_random_uuid(),
  add column daily_seen_on date,
  add column upcoming_seen boolean not null default false;

create function public.reset_calendar_in_app_reminders() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.reminder_version := gen_random_uuid();
  new.daily_seen_on := null;
  new.upcoming_seen := false;
  return new;
end;
$$;
revoke all on function public.reset_calendar_in_app_reminders() from public, anon, authenticated;

create trigger calendar_in_app_schedule_changed
before update on public.calendar_events for each row
when ((old.local_date, old.local_time, old.timezone, old.removed)
  is distinct from (new.local_date, new.local_time, new.timezone, new.removed))
execute function public.reset_calendar_in_app_reminders();

grant update (daily_seen_on, upcoming_seen) on public.calendar_events to authenticated;
create policy calendar_in_app_reminders_owner on public.calendar_events
  for update to authenticated
  using (user_id = (select auth.uid()) and not removed)
  with check (user_id = (select auth.uid()) and not removed);

create function public.confirm_calendar_in_app_reminders(p_events jsonb, p_day date) returns jsonb
language sql security invoker set search_path = '' as $$
  with confirmed as (
    update public.calendar_events e
    set daily_seen_on = coalesce(p_day, e.daily_seen_on),
        upcoming_seen = e.upcoming_seen or p_day is null
    from jsonb_to_recordset(p_events) as requested(id text, version uuid)
    where e.user_id = (select auth.uid()) and not e.removed
      and e.id = requested.id and e.reminder_version = requested.version
      and (p_day is not null or e.start_at is not null)
    returning e.id
  )
  select coalesce(jsonb_agg(id), '[]'::jsonb) from confirmed;
$$;
revoke all on function public.confirm_calendar_in_app_reminders(jsonb,date) from public, anon, authenticated;
grant execute on function public.confirm_calendar_in_app_reminders(jsonb,date) to authenticated;

create or replace function public.load_calendar_events(p_owner uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('revision', (select revision from public.calendar_revisions where user_id = p_owner),
    'items', coalesce((select jsonb_agg(jsonb_build_object(
      'id', e.id, 'title', e.title, 'date', e.local_date, 'time', coalesce(to_char(e.local_time,'HH24:MI'),''),
      'timezone', e.timezone, 'startAt', e.start_at, 'location', e.location, 'note', e.note, 'kind', e.kind, 'removed', e.removed,
      'reminderVersion', e.reminder_version, 'dailySeenOn', e.daily_seen_on, 'upcomingSeen', e.upcoming_seen,
      'pushStatus', coalesce((select jsonb_agg(jsonb_build_object('offset', j.reminder_offset, 'at', j.scheduled_at, 'status', j.status)
        order by j.reminder_offset desc) from public.calendar_push_jobs j where j.user_id=e.user_id and j.event_id=e.id and j.wanted),'[]'::jsonb),
      'cancellingPush', exists(select 1 from public.calendar_push_jobs j where j.user_id=e.user_id and j.event_id=e.id and not j.wanted
        and j.status not in ('cancelled','expired') and (j.attempts > 0 or j.provider_id is not null)))
      order by e.local_date, e.local_time, e.id) from public.calendar_events e where e.user_id = p_owner), '[]'::jsonb))
  where p_owner = (select auth.uid());
$$;
