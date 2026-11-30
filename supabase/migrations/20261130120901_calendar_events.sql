create table public.calendar_revisions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision uuid not null
);

create table public.calendar_events (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null check (char_length(id) between 1 and 100),
  title text not null check (char_length(title) between 1 and 120),
  local_date date not null,
  local_time time(0),
  timezone text not null,
  start_at timestamptz,
  location text not null default '' check (char_length(location) <= 300),
  note text not null default '' check (char_length(note) <= 5000),
  kind text not null check (kind in ('event', 'deadline', 'note')),
  removed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key(user_id, id)
);

create table public.calendar_push_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  event_id text not null,
  reminder_offset smallint not null check (reminder_offset in (15, 60)),
  scheduled_at timestamptz not null,
  title text not null,
  wanted boolean not null default true,
  status text not null default 'pending' check (status in ('pending', 'scheduled', 'no_device', 'failed', 'cancelled', 'expired')),
  provider_id uuid,
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  lease_id uuid,
  lease_until timestamptz,
  updated_at timestamptz not null default now(),
  foreign key (user_id,event_id) references public.calendar_events(user_id,id) on delete cascade
);
create index calendar_push_jobs_event on public.calendar_push_jobs(user_id,event_id);
create unique index calendar_push_jobs_current on public.calendar_push_jobs(user_id,event_id,reminder_offset) where wanted;
create index calendar_push_jobs_queue on public.calendar_push_jobs(next_attempt_at,scheduled_at)
  where status in ('pending','failed') or (not wanted and status not in ('cancelled','expired'));

alter table public.calendar_events enable row level security;
alter table public.calendar_revisions enable row level security;
alter table public.calendar_push_jobs enable row level security;
revoke all on public.calendar_events, public.calendar_revisions, public.calendar_push_jobs from public, anon, authenticated;
grant select on public.calendar_events, public.calendar_revisions, public.calendar_push_jobs to authenticated;
grant select, update on public.calendar_push_jobs to service_role;
create policy calendar_events_owner on public.calendar_events for select to authenticated using (user_id = (select auth.uid()));
create policy calendar_revision_owner on public.calendar_revisions for select to authenticated using (user_id = (select auth.uid()));
create policy calendar_push_owner on public.calendar_push_jobs for select to authenticated using (user_id = (select auth.uid()));

create function public.load_calendar_events(p_owner uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('revision', (select revision from public.calendar_revisions where user_id = p_owner),
    'items', coalesce((select jsonb_agg(jsonb_build_object(
      'id', e.id, 'title', e.title, 'date', e.local_date, 'time', coalesce(to_char(e.local_time,'HH24:MI'),''),
      'timezone', e.timezone, 'startAt', e.start_at, 'location', e.location, 'note', e.note, 'kind', e.kind, 'removed', e.removed,
      'pushStatus', coalesce((select jsonb_agg(jsonb_build_object('offset', j.reminder_offset, 'at', j.scheduled_at, 'status', j.status)
        order by j.reminder_offset desc) from public.calendar_push_jobs j where j.user_id=e.user_id and j.event_id=e.id and j.wanted),'[]'::jsonb),
      'cancellingPush', exists(select 1 from public.calendar_push_jobs j where j.user_id=e.user_id and j.event_id=e.id and not j.wanted
        and j.status not in ('cancelled','expired') and (j.attempts > 0 or j.provider_id is not null)))
      order by e.local_date, e.local_time, e.id) from public.calendar_events e where e.user_id = p_owner), '[]'::jsonb))
  where p_owner = (select auth.uid());
$$;

create function public.write_calendar_events(p_owner uuid,p_revision uuid,p_items jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  owner uuid := auth.uid();
  revision uuid;
  next_revision uuid := gen_random_uuid();
  item jsonb;
  previous public.calendar_events%rowtype;
  event_date date;
  event_time time(0);
  event_timezone text;
  event_start timestamptz;
  event_removed boolean;
  event_title text;
  event_kind text;
  push_changed boolean := false;
begin
  if owner is null or owner is distinct from p_owner then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items)>3000 then
    raise exception 'INVALID_CALENDAR_ITEMS' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('super-day-calendar:' || owner::text,0));
  select r.revision into revision from public.calendar_revisions r where r.user_id=owner;
  if revision is distinct from p_revision then raise exception 'CALENDAR_CONFLICT' using errcode='40001'; end if;
  if (select count(distinct i->>'id') from jsonb_array_elements(p_items) i) <> jsonb_array_length(p_items) then
    raise exception 'DUPLICATE_EVENT_ID' using errcode='22023';
  end if;
  for item in select value from jsonb_array_elements(p_items) loop
    select * into previous from public.calendar_events e where e.user_id=owner and e.id=item->>'id';
    if previous.removed then continue; end if;
    event_removed := coalesce((item->>'removed')::boolean,false);
    event_title := btrim(item->>'title');
    event_kind := coalesce(nullif(item->>'kind',''),'event');
    event_timezone := coalesce(nullif(item->>'timezone',''),'Asia/Ho_Chi_Minh');
    if (item->>'date') !~ '^\d{4}-\d{2}-\d{2}$' or coalesce(item->>'time','') !~ '^(|([01][0-9]|2[0-3]):[0-5][0-9])$'
      or not exists(select 1 from pg_catalog.pg_timezone_names where name=event_timezone) then
      raise exception 'INVALID_CALENDAR_TIME' using errcode='22023';
    end if;
    event_date := (item->>'date')::date;
    event_time := nullif(item->>'time','')::time;
    event_start := (event_date + event_time) at time zone event_timezone;
    if event_start at time zone event_timezone is distinct from (event_date + event_time) then
      raise exception 'INVALID_LOCAL_TIME' using errcode='22023';
    end if;
    insert into public.calendar_events as current_event(user_id,id,title,local_date,local_time,timezone,start_at,location,note,kind,removed)
    values(owner,item->>'id',event_title,event_date,event_time,event_timezone,event_start,coalesce(item->>'location',''),coalesce(item->>'note',''),event_kind,event_removed)
    on conflict (user_id,id) do update set title=excluded.title,local_date=excluded.local_date,local_time=excluded.local_time,
      timezone=excluded.timezone,start_at=excluded.start_at,location=excluded.location,note=excluded.note,kind=excluded.kind,removed=excluded.removed,updated_at=now()
    where (current_event.title,current_event.local_date,current_event.local_time,current_event.timezone,current_event.location,current_event.note,current_event.kind,current_event.removed)
      is distinct from (excluded.title,excluded.local_date,excluded.local_time,excluded.timezone,excluded.location,excluded.note,excluded.kind,excluded.removed);

    if (previous.start_at,previous.title,previous.removed) is distinct from (event_start,event_title,event_removed) then
      push_changed := true;
      update public.calendar_push_jobs j set wanted=false, next_attempt_at=now(), updated_at=now()
        where j.user_id=owner and j.event_id=item->>'id' and j.wanted;
      if not event_removed and event_start is not null then
        insert into public.calendar_push_jobs(user_id,event_id,reminder_offset,scheduled_at,title)
        select owner,item->>'id',offset_minutes,event_start-make_interval(mins=>offset_minutes),event_title
          from (values(60),(15)) reminder(offset_minutes) where event_start-make_interval(mins=>offset_minutes)>now();
      end if;
    end if;
  end loop;
  insert into public.calendar_revisions(user_id,revision) values(owner,next_revision)
  on conflict (user_id) do update set revision=excluded.revision;
  -- pg_net sends only after commit. The client and existing server cron can
  -- still process the durable queue if this immediate wake-up is unavailable.
  if push_changed and to_regnamespace('net') is not null and to_regclass('vault.decrypted_secrets') is not null then
    begin
      execute $enqueue$
        select net.http_post(url := cfg.url, headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',cfg.secret),
          body := jsonb_build_object('action','calendar-queue','owner',$1), timeout_milliseconds := 95000)
        from (select
          (select decrypted_secret from vault.decrypted_secrets where name='super_day_function_url' limit 1) as url,
          (select decrypted_secret from vault.decrypted_secrets where name='super_day_cron_secret' limit 1) as secret) cfg
        where cfg.url is not null and char_length(cfg.secret)>=32
      $enqueue$ using owner;
    exception when others then
      raise warning 'Could not wake calendar push queue';
    end;
  end if;
  return next_revision;
end;
$$;

create function public.claim_calendar_push(p_owner uuid,p_retry boolean) returns setof public.calendar_push_jobs
language plpgsql security invoker set search_path = '' as $$
begin
  -- Zero attempts means no provider request could have escaped the transaction.
  update public.calendar_push_jobs j set status='cancelled',updated_at=now()
    where not j.wanted and j.attempts=0 and j.provider_id is null and j.status='pending'
      and (p_owner is null or j.user_id=p_owner);
  update public.calendar_push_jobs j set status='expired',updated_at=now()
    where ((j.provider_id is null and j.scheduled_at<=now() and j.status in ('pending','failed','no_device'))
      or (not j.wanted and j.scheduled_at<=now()-interval '10 minutes' and j.status in ('scheduled','failed')))
      and (j.lease_until is null or j.lease_until<now()) and (p_owner is null or j.user_id=p_owner);
  return query with queued as (
    select j.id from public.calendar_push_jobs j
    where (p_owner is null or j.user_id=p_owner) and (j.lease_until is null or j.lease_until<now())
      and (j.next_attempt_at<=now() or (p_owner is not null and p_retry))
      and ((not j.wanted and j.status not in ('cancelled','expired','no_device'))
        or (j.wanted and j.status in ('pending','failed') and j.scheduled_at>now() and j.scheduled_at<now()+interval '28 days'
          and not exists(select 1 from public.calendar_push_jobs old where old.user_id=j.user_id and old.event_id=j.event_id
          and not old.wanted and old.status not in ('cancelled','expired','no_device'))))
    order by j.wanted,j.next_attempt_at,j.scheduled_at limit 20 for update of j skip locked
  ) update public.calendar_push_jobs j set lease_id=gen_random_uuid(),lease_until=now()+interval '2 minutes',
    attempts=j.attempts+1,updated_at=now() from queued where j.id=queued.id returning j.*;
end;
$$;

create function public.retry_calendar_device(p_owner uuid) returns void
language sql security invoker set search_path = '' as $$
  update public.calendar_push_jobs set id=gen_random_uuid(),status='pending',attempts=0,next_attempt_at=now(),updated_at=now()
    where user_id=p_owner and wanted and status='no_device' and scheduled_at>now() and lease_id is null;
$$;

revoke all on function public.load_calendar_events(uuid),public.write_calendar_events(uuid,uuid,jsonb),public.claim_calendar_push(uuid,boolean),public.retry_calendar_device(uuid) from public,anon,authenticated;
grant execute on function public.load_calendar_events(uuid),public.write_calendar_events(uuid,uuid,jsonb) to authenticated;
grant execute on function public.claim_calendar_push(uuid,boolean),public.retry_calendar_device(uuid) to service_role;
