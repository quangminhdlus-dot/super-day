begin;
insert into auth.users values ('11111111-1111-4111-8111-111111111111', now()), ('22222222-2222-4222-8222-222222222222', now()), ('33333333-3333-4333-8333-333333333333', null);
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select super_day.mutate('aaaaaaaa-0000-4000-8000-000000000001', 'task', '{"date":"2026-11-01","slot":1,"patch":{"title":"Việc thứ nhất"},"expected":{"title":""}}');
-- Replay after a lost response must return the original result without applying again or conflicting.
select super_day.mutate('aaaaaaaa-0000-4000-8000-000000000001', 'task', '{"date":"2026-11-01","slot":1,"patch":{"title":"Việc thứ nhất"},"expected":{"title":""}}');
select super_day.mutate(gen_random_uuid(), 'task', '{"date":"2026-11-01","slot":2,"patch":{"title":"Việc thứ hai"}}');
select super_day.mutate(gen_random_uuid(), 'task', '{"date":"2026-11-01","slot":3,"patch":{"title":"Việc thứ ba"}}');
select super_day.mutate(gen_random_uuid(), 'day', '{"date":"2026-11-01","patch":{"reflection":"Ghi chép riêng tư"}}');
do $$ begin
  if (select count(*) from super_day.tasks) <> 3 then raise exception 'Expected 3 tasks'; end if;
  begin perform super_day.mutate(gen_random_uuid(), 'task', '{"date":"2026-11-01","slot":4,"patch":{"title":"Fourth"}}'); raise exception 'Fourth task accepted'; exception when raise_exception then if sqlerrm = 'Fourth task accepted' then raise; end if; end;
  begin insert into super_day.tasks(user_id,date,slot,title) values(auth.uid(),'2026-11-01',4,'Bypass'); raise exception 'Direct write accepted'; exception when insufficient_privilege then null; end;
  begin perform super_day.mutate(gen_random_uuid(), 'task', '{"date":"2026-11-01","slot":1,"patch":{"title":"Stale change"},"expected":{"title":"Wrong old value"}}'); raise exception 'Conflict not detected'; exception when serialization_failure then null; end;
  begin perform super_day.mutate(gen_random_uuid(), 'task', '{"date":"2026-11-01","slot":1,"patch":{"carry_count":99}}'); raise exception 'Forged lineage accepted'; exception when raise_exception then if sqlerrm = 'Forged lineage accepted' then raise; end if; end;
  begin perform super_day.mutate(gen_random_uuid(), 'profile', '{"patch":{"timezone":"Not/A_Zone"}}'); raise exception 'Bad timezone accepted'; exception when raise_exception then if sqlerrm = 'Bad timezone accepted' then raise; end if; end;
end $$;
-- User B cannot read A's rows or move A's task. All lists/export use these same RLS-protected tables.
reset role;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
select set_config('test.private_task', (select id::text from super_day.tasks where slot=1), true);
set local role authenticated;
do $$ begin
  if (select count(*) from super_day.tasks) <> 0 or (select count(*) from super_day.days) <> 0 then raise exception 'Cross-account read'; end if;
  if (select count(*) from super_day.profiles) <> 1 then raise exception 'Cross-account profile read'; end if;
  begin update super_day.days set reflection='Hijack'; raise exception 'Cross-account write'; exception when insufficient_privilege then null; end;
  begin perform super_day.claim_due_reminders(); raise exception 'Client can claim jobs'; exception when insufficient_privilege then null; end;
end $$;
do $$ begin
  begin perform super_day.mutate(gen_random_uuid(), 'carry', jsonb_build_object('id', current_setting('test.private_task'), 'target','2026-11-02')); raise exception 'Cross-account carry accepted'; exception when raise_exception then if sqlerrm = 'Cross-account carry accepted' then raise; end if; end;
  perform super_day.delete_unfinished_task(gen_random_uuid(), current_setting('test.private_task')::uuid);
end $$;
-- Unverified accounts cannot mutate even with the authenticated database role.
select set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', true);
do $$ begin
  begin perform super_day.mutate(gen_random_uuid(), 'task', '{"date":"2026-11-01","slot":1,"patch":{"title":"Unverified"}}'); raise exception 'Unverified mutation'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
do $$ declare first_id uuid; next_id uuid; result jsonb; begin
  select id into first_id from super_day.tasks where slot=1 and date='2026-11-01';
  result := super_day.mutate(gen_random_uuid(), 'carry', jsonb_build_object('id',first_id,'target','2026-11-02'));
  next_id := (result->>'id')::uuid;
  result := super_day.mutate(gen_random_uuid(), 'carry', jsonb_build_object('id',next_id,'target','2026-11-03'));
  if (result->>'carry_count')::integer <> 2 then raise exception 'Carry count wrong'; end if;
  if (result->>'previous_task_id')::uuid <> next_id then raise exception 'Lineage missing'; end if;
  if not exists(select 1 from super_day.tasks where id=first_id and date='2026-11-01' and not completed) then raise exception 'History overwritten'; end if;
  begin perform super_day.mutate(gen_random_uuid(), 'carry', jsonb_build_object('id',first_id,'target','2026-11-04')); raise exception 'Duplicate carry accepted'; exception when raise_exception then if sqlerrm = 'Duplicate carry accepted' then raise; end if; end;
  perform super_day.mutate(gen_random_uuid(), 'task', '{"date":"2026-11-03","slot":1,"patch":{"completed":true}}');
  begin perform super_day.mutate(gen_random_uuid(), 'carry', jsonb_build_object('id',result->>'id','target','2026-11-04')); raise exception 'Completed task carried'; exception when raise_exception then if sqlerrm = 'Completed task carried' then raise; end if; end;
end $$;
do $$ declare source_id uuid; carried_id uuid; replacement_id uuid; request_id uuid := gen_random_uuid(); begin
  select id into source_id from super_day.tasks where slot=2 and date='2026-11-01';
  carried_id := (super_day.mutate(gen_random_uuid(), 'carry', jsonb_build_object('id', source_id, 'target', '2026-11-02'))->>'id')::uuid;
  begin perform super_day.delete_unfinished_task(gen_random_uuid(), source_id); raise exception 'History deletion accepted'; exception when serialization_failure then null; end;
  perform super_day.delete_unfinished_task(request_id, carried_id);
  if exists (select 1 from super_day.tasks where id = carried_id) then raise exception 'Selected carry was not deleted'; end if;
  if not exists (select 1 from super_day.tasks where id = source_id and title = 'Việc thứ hai' and carry_canceled and not completed) then raise exception 'Source history was changed or reactivated'; end if;
  if not exists (select 1 from super_day.tasks where date = '2026-11-01' and slot = 3 and title = 'Việc thứ ba') then raise exception 'Unrelated task was changed'; end if;
  replacement_id := (super_day.mutate(gen_random_uuid(), 'task', '{"date":"2026-11-02","slot":2,"patch":{"title":"Việc thứ hai"}}')->>'id')::uuid;
  perform super_day.delete_unfinished_task(request_id, carried_id);
  perform super_day.delete_unfinished_task(gen_random_uuid(), carried_id);
  if not exists (select 1 from super_day.tasks where id = replacement_id) then raise exception 'Replay deleted a new task with same title and slot'; end if;
  begin perform super_day.mutate(gen_random_uuid(), 'carry', jsonb_build_object('id', source_id, 'target', '2026-11-04')); raise exception 'Canceled history could be carried'; exception when raise_exception then if sqlerrm = 'Canceled history could be carried' then raise; end if; end;
end $$;
-- The test account without a verified email must not receive scheduled notifications.
reset role;
set local role service_role;
select count(*) as claimed from super_day.claim_due_reminders('2026-11-06 23:01:00+00');
do $$ begin
  if (select count(*) from super_day.notification_jobs where local_date='2026-11-07' and kind='morning') <> 2 then raise exception 'Timezone scheduling or verified-account filtering wrong'; end if;
  if (select count(*) from super_day.claim_due_reminders('2026-11-06 23:02:00+00')) <> 0 then raise exception 'Duplicate daily notifications'; end if;
  if (select count(*) from super_day.claim_due_reminders('2026-11-06 23:05:00+00')) <> 2 then raise exception 'Expired lease not retried'; end if;
  if (select count(*) from super_day.notification_jobs) <> 2 then raise exception 'Retries created extra jobs'; end if;
end $$;
reset role;
-- These edits and scheduler checks run only in the isolated test database.
-- A wall-time edit must affect only its kind and retain the account timezone.
set local role authenticated;
select super_day.mutate(gen_random_uuid(), 'reminder', '{"kind":"morning","patch":{"time":"00:00"}}');
do $$ begin
  if (select time from super_day.reminder_settings where kind='morning') <> '00:00'::time then raise exception 'Midnight not saved'; end if;
  if (select count(*) from super_day.reminder_settings where (kind='noon' and time='13:00'::time) or (kind='evening' and time='20:30'::time)) <> 2 then raise exception 'Other reminder times changed'; end if;
  if exists(select 1 from super_day.reminder_settings where not enabled and kind <> 'coach_week') then raise exception 'Reminder switches changed'; end if;
  if (select timezone from super_day.profiles) <> 'Asia/Ho_Chi_Minh' then raise exception 'Timezone changed with time edit'; end if;
end $$;
reset role;
set local role service_role;
do $$ begin
  if (select count(*) from super_day.claim_due_reminders('2026-11-07 16:59:59+00')) <> 0 then raise exception 'Midnight reminder sent early'; end if;
  if (select count(*) from super_day.claim_due_reminders('2026-11-07 17:00:00+00')) <> 1 then raise exception 'GMT+7 midnight reminder missed'; end if;
  if not exists(select 1 from super_day.notification_jobs where user_id='11111111-1111-4111-8111-111111111111' and kind='morning' and local_date='2026-11-08') then raise exception 'Wrong date at midnight'; end if;
end $$;
reset role;
set local role authenticated;
select super_day.mutate(gen_random_uuid(), 'profile', '{"patch":{"timezone":"America/New_York"}}');
select super_day.mutate(gen_random_uuid(), 'reminder', '{"kind":"morning","patch":{"time":"12:00"}}');
select super_day.mutate(gen_random_uuid(), 'reminder', '{"kind":"evening","patch":{"time":"23:59"}}');
reset role;
set local role service_role;
do $$ begin
  if (select count(*) from super_day.claim_due_reminders('2026-11-09 16:59:59+00')) <> 0 then raise exception '12 PM interpreted as AM'; end if;
  if (select count(*) from super_day.claim_due_reminders('2026-11-09 17:00:00+00')) <> 1 then raise exception 'Custom-zone noon missed'; end if;
  if (select count(*) from super_day.claim_due_reminders('2026-11-09 18:00:00+00')) <> 1 then raise exception 'Custom-zone 13:00 missed'; end if;
  if (select count(*) from super_day.claim_due_reminders('2026-11-10 04:59:00+00')) <> 1 then raise exception 'Custom-zone 23:59 missed'; end if;
  if not exists(select 1 from super_day.notification_jobs where user_id='11111111-1111-4111-8111-111111111111' and kind='evening' and local_date='2026-11-09') then raise exception '23:59 used UTC date instead of account date'; end if;
  if (select count(*) from super_day.reminder_settings where user_id='22222222-2222-4222-8222-222222222222' and enabled and ((kind='morning' and time='06:00'::time) or (kind='noon' and time='13:00'::time) or (kind='evening' and time='20:30'::time))) <> 3 then raise exception 'Other account schedules changed'; end if;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
do $$ declare first_revision uuid; next_revision uuid; begin
  first_revision := super_day.write_workspace_list(auth.uid(), 'ideas', null, '[{"id":"one","title":"Ý tưởng giữ nguyên","note":"Nội dung gốc"}]');
  next_revision := super_day.write_workspace_list(auth.uid(), 'ideas', first_revision, '[{"id":"one","title":"Ý tưởng giữ nguyên","note":"Nội dung gốc","status":"deleted"}]');
  if next_revision = first_revision or (select items->0->>'note' from super_day.workspace_lists where collection='ideas') <> 'Nội dung gốc' then
    raise exception 'Soft deletion lost the idea or did not advance revision';
  end if;
  begin perform super_day.write_workspace_list(auth.uid(), 'ideas', first_revision, '[]'); raise exception 'Stale workspace write accepted'; exception when serialization_failure then null; end;
  perform super_day.write_workspace_list(auth.uid(), 'phases', null, '[{"id":"p2","position":1},{"id":"p1","position":2}]');
  if (select items->0->>'id' from super_day.workspace_lists where collection='phases') <> 'p2' then raise exception 'Roadmap order was changed'; end if;
end $$;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $$ begin
  if exists(select 1 from super_day.workspace_lists) then raise exception 'Workspace lists visible across accounts'; end if;
  begin perform super_day.write_workspace_list('11111111-1111-4111-8111-111111111111', 'phases', null, '[]'); raise exception 'Workspace write accepted a foreign owner'; exception when insufficient_privilege then null; end;
  begin insert into super_day.workspace_lists(user_id,collection,items) values ('11111111-1111-4111-8111-111111111111','phases','[]'); raise exception 'Workspace direct insert accepted a foreign owner'; exception when insufficient_privilege then null; end;
  update super_day.workspace_lists set items='[]' where collection='ideas';
  if found then raise exception 'Workspace update crossed accounts'; end if;
end $$;
reset role;
set local role anon;
do $$ begin
  begin perform super_day.mutate(gen_random_uuid(),'profile','{}'); raise exception 'Anonymous RPC accepted'; exception when insufficient_privilege then null; end;
  begin perform super_day.delete_unfinished_task(gen_random_uuid(), gen_random_uuid()); raise exception 'Anonymous deletion accepted'; exception when insufficient_privilege then null; end;
  begin perform * from super_day.tasks; raise exception 'Anonymous read accepted'; exception when insufficient_privilege then null; end;
  begin perform * from super_day.workspace_lists; raise exception 'Anonymous workspace read accepted'; exception when insufficient_privilege then null; end;
  begin perform super_day.write_workspace_list(gen_random_uuid(), 'ideas', null, '[]'); raise exception 'Anonymous workspace write accepted'; exception when insufficient_privilege then null; end;
  begin perform super_day.load_calendar_events(gen_random_uuid()); raise exception 'Anonymous calendar read accepted'; exception when insufficient_privilege then null; end;
end $$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
do $$ declare
  revision uuid;
  payload jsonb := jsonb_build_array(jsonb_build_object('id','calendar-test','title','Cuộc hẹn đi ăn tối',
    'date',(now() at time zone 'Asia/Ho_Chi_Minh')::date+2,'time','19:00','timezone','Asia/Ho_Chi_Minh','location','Hà Nội'));
begin
  revision := super_day.write_calendar_events(auth.uid(), null, payload);
  if (super_day.load_calendar_events(auth.uid())->'items'->0->>'location') <> 'Hà Nội' or
    (select start_at at time zone 'UTC' from super_day.calendar_events where id='calendar-test')::time <> '12:00'::time then
    raise exception 'Calendar location or timezone was not saved';
  end if;
  if (select count(*) from super_day.calendar_push_jobs where wanted and (scheduled_at at time zone 'UTC')::time in ('11:00'::time,'11:45'::time)) <> 2 then
    raise exception 'Calendar must queue both reminders at the correct UTC time';
  end if;
  begin perform super_day.write_calendar_events(auth.uid(), null, payload); raise exception 'Calendar accepted a stale write'; exception when serialization_failure then null; end;
  revision := super_day.write_calendar_events(auth.uid(), revision, jsonb_set(payload,'{0,time}','"20:00"'));
  if (select count(*) from super_day.calendar_push_jobs where not wanted) <> 2 or
     (select count(*) from super_day.calendar_push_jobs where wanted and (scheduled_at at time zone 'UTC')::time in ('12:00'::time,'12:45'::time)) <> 2 then
    raise exception 'Calendar edit failed to replace the reminders';
  end if;
  revision := super_day.write_calendar_events(auth.uid(), revision, jsonb_set(payload,'{0,removed}','true'));
  perform super_day.write_calendar_events(auth.uid(), revision, payload);
  if exists(select 1 from super_day.calendar_push_jobs where wanted) or not (select removed from super_day.calendar_events where id='calendar-test') then
    raise exception 'Calendar deletion did not cancel reminders or allowed a stale import';
  end if;
  begin update super_day.calendar_events set title='Direct write'; raise exception 'Calendar accepts direct writes'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $$ begin
  if exists(select 1 from super_day.calendar_events) or exists(select 1 from super_day.calendar_push_jobs) or
    super_day.load_calendar_events('11111111-1111-4111-8111-111111111111') is not null then raise exception 'Calendar data visible across accounts'; end if;
  begin perform super_day.write_calendar_events('11111111-1111-4111-8111-111111111111', null, '[]'); raise exception 'Calendar accepted a foreign owner'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role service_role;
do $$ begin
  if exists(select 1 from super_day.claim_calendar_push(null,false)) then raise exception 'A deleted event produced a notification'; end if;
  if (select count(*) from super_day.calendar_push_jobs where status='cancelled') <> 4 then raise exception 'Superseded unsent notices were not discarded'; end if;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
do $$
declare
  owner uuid := auth.uid();
  revision uuid := (select r.revision from super_day.calendar_revisions r);
  payload jsonb := '[{"id":"timed","title":"Timed","date":"2026-12-03","time":"09:00"},
    {"id":"untimed","title":"Untimed","date":"2026-12-03"}]';
  timed jsonb;
  untimed jsonb;
  version uuid;
  first_version uuid;
begin
  revision := super_day.write_calendar_events(owner, revision, payload);
  select reminder_version into first_version from super_day.calendar_events where id='timed';
  timed := jsonb_build_array(jsonb_build_object('id','timed','version',first_version));
  untimed := (select jsonb_build_array(jsonb_build_object('id',id,'version',reminder_version)) from super_day.calendar_events where id='untimed');

  if super_day.confirm_calendar_in_app_reminders(timed, '2026-12-03') <> '["timed"]'::jsonb
    or exists(select 1 from super_day.calendar_events where upcoming_seen) then
    raise exception 'Daily confirmation changed the upcoming flag';
  end if;
  if super_day.confirm_calendar_in_app_reminders(untimed, null) <> '[]'::jsonb then
    raise exception 'An untimed event accepted upcoming confirmation';
  end if;
  if super_day.confirm_calendar_in_app_reminders(timed, null) <> '["timed"]'::jsonb
    or super_day.confirm_calendar_in_app_reminders(timed, null) <> '["timed"]'::jsonb then
    raise exception 'Upcoming confirmation was not idempotent';
  end if;
  if not exists(select 1 from jsonb_array_elements(super_day.load_calendar_events(owner)->'items') item
    where item->>'id'='timed' and item->>'dailySeenOn'='2026-12-03' and (item->>'upcomingSeen')::boolean)
    or exists(select 1 from super_day.calendar_events where id='untimed' and (daily_seen_on is not null or upcoming_seen)) then
    raise exception 'Confirmation was not readable or affected a different event';
  end if;

  perform set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
  if super_day.confirm_calendar_in_app_reminders(timed, '2026-12-04') <> '[]'::jsonb then
    raise exception 'Foreign confirmation accepted';
  end if;
  update super_day.calendar_events set upcoming_seen=false where id='timed';
  if found then raise exception 'Direct confirmation crossed accounts'; end if;
  perform set_config('request.jwt.claim.sub',owner::text,true);

  revision := super_day.write_calendar_events(owner, revision, jsonb_set(payload,'{0,note}','"New note"'));
  if not exists(select 1 from super_day.calendar_events where id='timed' and reminder_version=first_version
    and daily_seen_on='2026-12-03' and upcoming_seen) then
    raise exception 'A note edit reset confirmations';
  end if;
  revision := super_day.write_calendar_events(owner, revision, jsonb_set(payload,'{0,time}','"10:00"'));
  revision := super_day.write_calendar_events(owner, revision, payload);
  select reminder_version into version from super_day.calendar_events where id='timed';
  if version=first_version or exists(select 1 from super_day.calendar_events where id='timed' and (daily_seen_on is not null or upcoming_seen))
    or super_day.confirm_calendar_in_app_reminders(timed, null) <> '[]'::jsonb then
    raise exception 'Changing a schedule preserved an old confirmation or accepted a stale write';
  end if;
  perform super_day.write_calendar_events(owner, revision, jsonb_set(payload,'{0,removed}','true'));
  if super_day.confirm_calendar_in_app_reminders(jsonb_build_array(jsonb_build_object('id','timed','version',version)), '2026-12-03') <> '[]'::jsonb then
    raise exception 'A deleted event accepted a confirmation';
  end if;
end $$;
reset role;
set local role anon;
do $$ begin
  begin perform super_day.confirm_calendar_in_app_reminders('[]', null); raise exception 'Anonymous confirmation accepted'; exception when insufficient_privilege then null; end;
end $$;
-- P1 đợt 2 ("1 + 2"): Việc số 1 có câu "nếu… thì…", Việc nhỏ có giờ nhắc; dữ liệu cũ giữ nguyên.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
do $$ declare r jsonb; small_id uuid; begin
  -- A legacy small task written before the upgrade keeps its title and gets empty new fields.
  r := super_day.mutate(gen_random_uuid(), 'task', '{"date":"2026-12-01","slot":2,"patch":{"title":"Việc cũ ở ô 2"}}');
  if r->>'title' <> 'Việc cũ ở ô 2' or r->>'if_then' <> '' or r->'remind_time' <> 'null'::jsonb then raise exception 'Legacy task fields wrong: %', r; end if;
  r := super_day.mutate(gen_random_uuid(), 'task', '{"date":"2026-12-01","slot":1,"patch":{"title":"Viết chương 3","if_then":"Nếu 8:00 chưa mở máy thì viết 10 phút trên giấy"},"expected":{"title":""}}');
  if r->>'if_then' <> 'Nếu 8:00 chưa mở máy thì viết 10 phút trên giấy' then raise exception 'if_then not saved'; end if;
  r := super_day.mutate(gen_random_uuid(), 'task', '{"date":"2026-12-01","slot":2,"patch":{"remind_time":"15:30"},"expected":{"remind_time":null}}');
  if r->>'remind_time' <> '15:30:00' or r->>'title' <> 'Việc cũ ở ô 2' then raise exception 'remind_time not saved: %', r; end if;
  r := super_day.mutate(gen_random_uuid(), 'task', '{"date":"2026-12-01","slot":2,"patch":{"remind_time":null}}');
  if r->'remind_time' <> 'null'::jsonb then raise exception 'remind_time not cleared'; end if;
  begin perform super_day.mutate(gen_random_uuid(), 'task', '{"date":"2026-12-01","slot":1,"patch":{"remind_time":"09:00"}}'); raise exception 'Slot 1 reminder accepted'; exception when raise_exception then if sqlerrm = 'Slot 1 reminder accepted' then raise; end if; end;
  begin perform super_day.mutate(gen_random_uuid(), 'task', '{"date":"2026-12-01","slot":3,"patch":{"title":"Gọi mẹ","if_then":"Nếu… thì…"}}'); raise exception 'Small if_then accepted'; exception when raise_exception then if sqlerrm = 'Small if_then accepted' then raise; end if; end;
  begin perform super_day.mutate(gen_random_uuid(), 'task', '{"date":"2026-12-01","slot":1,"patch":{"if_then":"Đổi ý"},"expected":{"if_then":"Sai giá trị cũ"}}'); raise exception 'if_then conflict missed'; exception when serialization_failure then null; end;
  begin perform super_day.mutate(gen_random_uuid(), 'task', jsonb_build_object('date','2026-12-01','slot',1,'patch',jsonb_build_object('if_then',repeat('x',1001)))); raise exception 'Long if_then accepted'; exception when check_violation then null; end;
  -- Carry: Việc số 1 lands in slot 1 with its plan; a small task lands in a small slot without yesterday's time.
  perform super_day.mutate(gen_random_uuid(), 'task', '{"date":"2026-12-01","slot":2,"patch":{"remind_time":"15:30"}}');
  select id into small_id from super_day.tasks where date = '2026-12-01' and slot = 2;
  r := super_day.mutate(gen_random_uuid(), 'carry', jsonb_build_object('id', small_id, 'target', '2026-12-02'));
  if (r->>'slot')::int <> 2 or r->'remind_time' <> 'null'::jsonb or r->>'if_then' <> '' then raise exception 'Small carry wrong: %', r; end if;
  r := super_day.mutate(gen_random_uuid(), 'carry', jsonb_build_object('id', (select id from super_day.tasks where date = '2026-12-01' and slot = 1), 'target', '2026-12-02'));
  if (r->>'slot')::int <> 1 or r->>'if_then' <> 'Nếu 8:00 chưa mở máy thì viết 10 phút trên giấy' then raise exception 'First carry wrong: %', r; end if;
  begin insert into super_day.tasks(user_id,date,slot,title,if_then) values(auth.uid(),'2026-12-03',2,'Bypass','x'); raise exception 'Direct write accepted'; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
  begin insert into super_day.tasks(user_id,date,slot,title,if_then) values('11111111-1111-4111-8111-111111111111','2026-12-01',3,'Bỏ qua RPC','x'); raise exception 'Constraint missing'; exception when check_violation then null; end;
end $$;
-- P1 đợt 3: Nếp sống. Thói quen đi qua mutate, giới hạn khe, thứ tự hàng chờ, cách ly tài khoản.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
do $$ declare r jsonb; a uuid := 'a0000000-0000-4000-8000-000000000001'; b uuid := 'a0000000-0000-4000-8000-000000000002';
  c uuid := 'a0000000-0000-4000-8000-000000000003'; d uuid := 'a0000000-0000-4000-8000-000000000004'; op uuid := gen_random_uuid(); begin
  r := super_day.mutate(op, 'habit', jsonb_build_object('id', a, 'patch', jsonb_build_object('name', 'Vận động', 'days', '[5,1,2,3,4,1]'::jsonb, 'tiny_version', 'Đi bộ nhanh 10 phút')));
  if r->>'zone' <> 'queue' or r->'days' <> '[1,2,3,4,5]'::jsonb or (r->>'position')::int <> 0 then raise exception 'New habit wrong: %', r; end if;
  -- Replaying the same offline operation returns the first result and does not create a second habit.
  perform super_day.mutate(op, 'habit', jsonb_build_object('id', a, 'patch', jsonb_build_object('name', 'Vận động')));
  if (select count(*) from super_day.habits) <> 1 then raise exception 'Replay applied twice'; end if;
  perform super_day.mutate(gen_random_uuid(), 'habit', jsonb_build_object('id', b, 'patch', jsonb_build_object('name', 'Bỏ điện thoại khỏi phòng ngủ', 'kind', 'break')));
  perform super_day.mutate(gen_random_uuid(), 'habit', jsonb_build_object('id', c, 'patch', jsonb_build_object('name', 'Dậy 5:30')));
  perform super_day.mutate(gen_random_uuid(), 'habit', jsonb_build_object('id', d, 'patch', jsonb_build_object('name', 'Học tiếng Anh')));
  if (select string_agg(name, '|' order by position) from super_day.habits where zone = 'queue') <> 'Vận động|Bỏ điện thoại khỏi phòng ngủ|Dậy 5:30|Học tiếng Anh' then raise exception 'Queue order wrong'; end if;
  r := super_day.mutate(gen_random_uuid(), 'habit-order', jsonb_build_object('zone', 'queue', 'ids', jsonb_build_array(d, a, b, c)));
  if (select string_agg(name, '|' order by position) from super_day.habits where zone = 'queue') <> 'Học tiếng Anh|Vận động|Bỏ điện thoại khỏi phòng ngủ|Dậy 5:30' then raise exception 'Reorder wrong'; end if;
  -- Không giới hạn (anh chốt 23/12/2026): đưa cả bốn thói quen vào khe vẫn được, dù cài đặt cũ ghi max_slots nhỏ.
  perform super_day.mutate(gen_random_uuid(), 'lifestyle', '{"patch":{"max_slots":2}}');
  r := super_day.mutate(gen_random_uuid(), 'habit', jsonb_build_object('id', a, 'patch', '{"zone":"slot"}'::jsonb));
  if r->>'zone' <> 'slot' or r->>'slot_started_on' is null then raise exception 'Move to slot wrong: %', r; end if;
  perform super_day.mutate(gen_random_uuid(), 'habit', jsonb_build_object('id', b, 'patch', '{"zone":"slot"}'::jsonb));
  perform super_day.mutate(gen_random_uuid(), 'habit', jsonb_build_object('id', c, 'patch', '{"zone":"slot"}'::jsonb));
  perform super_day.mutate(gen_random_uuid(), 'habit', jsonb_build_object('id', d, 'patch', '{"zone":"slot"}'::jsonb));
  if (select count(*) from super_day.habits where zone = 'slot') <> 4 then raise exception 'Slot limit still enforced'; end if;
  r := super_day.mutate(gen_random_uuid(), 'lifestyle', '{"patch":{"max_slots":1}}');
  r := super_day.mutate(gen_random_uuid(), 'lifestyle', '{"patch":{"max_slots":3}}');
  if (r->>'max_slots')::int <> 3 or (r->>'graduation_score')::numeric <> 5.5 then raise exception 'Settings wrong: %', r; end if;
  perform super_day.mutate(gen_random_uuid(), 'habit', jsonb_build_object('id', c, 'patch', '{"zone":"foundation"}'::jsonb));
  perform super_day.mutate(gen_random_uuid(), 'habit', jsonb_build_object('id', d, 'patch', '{"zone":"slot"}'::jsonb));
  begin perform super_day.mutate(gen_random_uuid(), 'habit', jsonb_build_object('id', a, 'patch', '{"cue":"Sau khi"}'::jsonb, 'expected', '{"cue":"giá trị cũ sai"}'::jsonb)); raise exception 'Habit conflict missed'; exception when serialization_failure then null; end;
  begin perform super_day.mutate(gen_random_uuid(), 'habit', jsonb_build_object('id', a, 'patch', '{"owner":"x"}'::jsonb)); raise exception 'Unknown habit field accepted'; exception when raise_exception then if sqlerrm = 'Unknown habit field accepted' then raise; end if; end;
  begin perform super_day.mutate(gen_random_uuid(), 'habit', jsonb_build_object('id', a, 'patch', '{"days":[]}'::jsonb)); raise exception 'Empty schedule accepted'; exception when check_violation then null; end;
  begin insert into super_day.habits(user_id, name) values (auth.uid(), 'Bypass'); raise exception 'Direct habit write accepted'; exception when insufficient_privilege then null; end;
  begin perform super_day.apply_lifestyle_mutation(auth.uid(), 'lifestyle', '{"patch":{"max_slots":1}}'); raise exception 'Helper callable by client'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $$ begin
  if (select count(*) from super_day.habits) <> 0 or (select count(*) from super_day.lifestyle_settings) <> 0 then raise exception 'Cross-account habit read'; end if;
  begin perform super_day.mutate(gen_random_uuid(), 'habit', '{"id":"a0000000-0000-4000-8000-000000000001","patch":{"name":"Chiếm"}}'); raise exception 'Cross-account habit write'; exception when raise_exception then if sqlerrm = 'Cross-account habit write' then raise; end if; end;
  perform super_day.mutate(gen_random_uuid(), 'habit-delete', '{"id":"a0000000-0000-4000-8000-000000000001"}');
  perform super_day.mutate(gen_random_uuid(), 'habit-order', '{"zone":"slot","ids":["a0000000-0000-4000-8000-000000000001"]}');
end $$;
reset role;
do $$ begin
  if (select name from super_day.habits where id = 'a0000000-0000-4000-8000-000000000001') <> 'Vận động' then raise exception 'Another account changed a habit'; end if;
  if (select count(*) from super_day.habits where user_id = '11111111-1111-4111-8111-111111111111') <> 4 then raise exception 'Another account deleted a habit'; end if;
end $$;
-- Lát 1 Nhịp sống: vùng Việc nhẹ trong nhịp không chiếm khe, buổi và thứ tự trong buổi, tích được việc nhẹ.
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
do $$ declare r jsonb; e uuid := 'a0000000-0000-4000-8000-000000000011'; f uuid := 'a0000000-0000-4000-8000-000000000012'; begin
  r := super_day.mutate(gen_random_uuid(), 'habit', jsonb_build_object('id', e, 'patch', jsonb_build_object('name', 'Hơi thở tỏa sáng', 'zone', 'rhythm', 'part_of_day', 'morning')));
  if r->>'zone' <> 'rhythm' or r->>'part_of_day' <> 'morning' or r->>'slot_started_on' is null then raise exception 'Rhythm habit wrong (lần rèn bắt đầu từ ngày đưa ra Hôm nay): %', r; end if;
  -- Khe đang đầy (3 trên 3 ở bước trước) mà việc nhẹ vẫn vào được: việc nhẹ không đếm vào giới hạn khe.
  r := super_day.mutate(gen_random_uuid(), 'habit', jsonb_build_object('id', f, 'patch', jsonb_build_object('name', 'Thiền tầm nhìn', 'zone', 'rhythm', 'part_of_day', 'morning', 'day_order', 5)));
  if (r->>'day_order')::int <> 5 then raise exception 'Day order not saved: %', r; end if;
  r := super_day.mutate(gen_random_uuid(), 'habit', jsonb_build_object('id', e, 'patch', jsonb_build_object('name', 'x')));
  if r->>'part_of_day' <> 'morning' then raise exception 'Part of day lost on edit: %', r; end if;
  begin perform super_day.mutate(gen_random_uuid(), 'habit', jsonb_build_object('id', e, 'patch', '{"part_of_day":"night"}'::jsonb)); raise exception 'Bad part of day accepted'; exception when check_violation then null; end;
  begin perform super_day.mutate(gen_random_uuid(), 'habit', jsonb_build_object('id', e, 'patch', '{"zone":"later"}'::jsonb)); raise exception 'Bad zone accepted'; exception when check_violation then null; end;
  perform super_day.mutate(gen_random_uuid(), 'habit-order', jsonb_build_object('zone', 'rhythm', 'ids', jsonb_build_array(f, e)));
  if (select position from super_day.habits where id = f) <> 0 then raise exception 'Rhythm reorder wrong'; end if;
  r := super_day.mutate(gen_random_uuid(), 'habit-log', jsonb_build_object('habit_id', e, 'date', '2026-12-01', 'status', 'full'));
  if r->>'status' <> 'full' then raise exception 'Rhythm log wrong: %', r; end if;
end $$;
-- Hôm nay mới (13/12/2026): độ khó và mốc. Từ 23/12/2026 không còn giới hạn số việc khó hay việc khó cộng vừa đang rèn.
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
do $$ declare r jsonb; h1 uuid := 'a0000000-0000-4000-8000-000000000021'; h2 uuid := 'a0000000-0000-4000-8000-000000000022'; h3 uuid := 'a0000000-0000-4000-8000-000000000023'; h4 uuid := 'a0000000-0000-4000-8000-000000000024'; begin
  r := super_day.mutate(gen_random_uuid(), 'habit', jsonb_build_object('id', h1, 'patch', '{"name":"Khó 1","difficulty":3,"target_days":100}'::jsonb));
  if (r->>'difficulty')::int <> 3 or (r->>'target_days')::int <> 100 or r->>'zone' <> 'queue' then raise exception 'Difficulty not saved: %', r; end if;
  perform super_day.mutate(gen_random_uuid(), 'habit', jsonb_build_object('id', h2, 'patch', '{"name":"Khó 2","difficulty":3}'::jsonb));
  perform super_day.mutate(gen_random_uuid(), 'habit', jsonb_build_object('id', h3, 'patch', '{"name":"Khó 3","difficulty":3}'::jsonb));
  perform super_day.mutate(gen_random_uuid(), 'habit', jsonb_build_object('id', h4, 'patch', '{"name":"Khó 4","difficulty":3}'::jsonb));
  r := super_day.mutate(gen_random_uuid(), 'habit', jsonb_build_object('id', h1, 'patch', '{"zone":"rhythm"}'::jsonb));
  if r->>'slot_started_on' is null then raise exception 'Training start missing: %', r; end if;
  -- Việc khó thứ hai, thứ ba, thứ tư đều vào rèn được, và đổi độ khó một việc đang rèn lên Khó cũng được.
  perform super_day.mutate(gen_random_uuid(), 'habit', jsonb_build_object('id', h2, 'patch', '{"zone":"rhythm"}'::jsonb));
  perform super_day.mutate(gen_random_uuid(), 'habit', jsonb_build_object('id', h3, 'patch', '{"zone":"rhythm"}'::jsonb));
  perform super_day.mutate(gen_random_uuid(), 'habit', jsonb_build_object('id', h4, 'patch', '{"zone":"slot"}'::jsonb));
  if (select count(*) from super_day.habits where zone in ('slot', 'rhythm') and difficulty = 3) < 4 then raise exception 'Hard limit still enforced'; end if;
  perform super_day.mutate(gen_random_uuid(), 'habit', jsonb_build_object('id', 'a0000000-0000-4000-8000-000000000011'::uuid, 'patch', '{"difficulty":3}'::jsonb));
  begin perform super_day.mutate(gen_random_uuid(), 'habit', jsonb_build_object('id', h3, 'patch', '{"difficulty":4}'::jsonb)); raise exception 'Bad difficulty accepted'; exception when check_violation then null; end;
  perform super_day.mutate(gen_random_uuid(), 'habit-delete', jsonb_build_object('id', h1));
  perform super_day.mutate(gen_random_uuid(), 'habit-delete', jsonb_build_object('id', h2));
  perform super_day.mutate(gen_random_uuid(), 'habit-delete', jsonb_build_object('id', h3));
  perform super_day.mutate(gen_random_uuid(), 'habit-delete', jsonb_build_object('id', h4));
  perform super_day.mutate(gen_random_uuid(), 'habit', jsonb_build_object('id', 'a0000000-0000-4000-8000-000000000011'::uuid, 'patch', '{"difficulty":1}'::jsonb));
end $$;
-- Đợt A: tích thói quen mỗi ngày qua mutate, đúng kiểu, không tích ngày tương lai, cách ly tài khoản, xóa theo thói quen.
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
do $$ declare r jsonb; a uuid := 'a0000000-0000-4000-8000-000000000001'; b uuid := 'a0000000-0000-4000-8000-000000000002'; op uuid := gen_random_uuid(); begin
  r := super_day.mutate(op, 'habit-log', jsonb_build_object('habit_id', a, 'date', '2026-12-01', 'status', 'tiny'));
  if r->>'status' <> 'tiny' or r ? 'user_id' then raise exception 'Habit log wrong: %', r; end if;
  perform super_day.mutate(op, 'habit-log', jsonb_build_object('habit_id', a, 'date', '2026-12-01', 'status', 'full'));
  if (select status from super_day.habit_logs where habit_id = a) <> 'tiny' then raise exception 'Habit log replay applied twice'; end if;
  perform super_day.mutate(gen_random_uuid(), 'habit-log', jsonb_build_object('habit_id', a, 'date', '2026-12-01', 'status', 'full'));
  if (select count(*) from super_day.habit_logs where habit_id = a) <> 1 or (select status from super_day.habit_logs where habit_id = a) <> 'full' then raise exception 'Habit log update wrong'; end if;
  perform super_day.mutate(gen_random_uuid(), 'habit-log', jsonb_build_object('habit_id', b, 'date', '2026-12-01', 'status', 'kept'));
  begin perform super_day.mutate(gen_random_uuid(), 'habit-log', jsonb_build_object('habit_id', b, 'date', '2026-12-02', 'status', 'full')); raise exception 'Build status on break habit'; exception when raise_exception then if sqlerrm = 'Build status on break habit' then raise; end if; end;
  begin perform super_day.mutate(gen_random_uuid(), 'habit-log', jsonb_build_object('habit_id', a, 'date', '2026-12-02', 'status', 'kept')); raise exception 'Break status on build habit'; exception when raise_exception then if sqlerrm = 'Break status on build habit' then raise; end if; end;
  begin perform super_day.mutate(gen_random_uuid(), 'habit-log', jsonb_build_object('habit_id', a, 'date', (current_date + 3)::text, 'status', 'full')); raise exception 'Future log accepted'; exception when raise_exception then if sqlerrm = 'Future log accepted' then raise; end if; end;
  perform super_day.mutate(gen_random_uuid(), 'habit-log', jsonb_build_object('habit_id', b, 'date', '2026-12-01', 'status', null));
  if exists(select 1 from super_day.habit_logs where habit_id = b) then raise exception 'Unlog failed'; end if;
  begin insert into super_day.habit_logs(user_id, habit_id, date, status) values (auth.uid(), a, '2026-12-03', 'full'); raise exception 'Direct log write accepted'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $$ begin
  if (select count(*) from super_day.habit_logs) <> 0 then raise exception 'Cross-account log read'; end if;
  begin perform super_day.mutate(gen_random_uuid(), 'habit-log', '{"habit_id":"a0000000-0000-4000-8000-000000000001","date":"2026-12-01","status":"missed"}'); raise exception 'Cross-account log write'; exception when raise_exception then if sqlerrm = 'Cross-account log write' then raise; end if; end;
end $$;
-- Lát 2 (13/12/2026): mức 1 đến 3, mô tả mức 2, rà soát bốn câu mức tự động và câu còn giữ không.
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
do $$ declare r jsonb; a uuid := 'a0000000-0000-4000-8000-000000000001'; b uuid := 'a0000000-0000-4000-8000-000000000002'; op uuid := gen_random_uuid(); begin
  r := super_day.mutate(gen_random_uuid(), 'habit', jsonb_build_object('id', a, 'patch', '{"level_2":"Đi bộ 20 phút"}'::jsonb));
  if r->>'level_2' <> 'Đi bộ 20 phút' then raise exception 'Level 2 not saved: %', r; end if;
  r := super_day.mutate(gen_random_uuid(), 'habit-log', jsonb_build_object('habit_id', a, 'date', '2026-12-04', 'status', 'full', 'level', 2));
  if (r->>'level')::int <> 2 or r->>'status' <> 'full' then raise exception 'Level log wrong: %', r; end if;
  r := super_day.mutate(gen_random_uuid(), 'habit-log', jsonb_build_object('habit_id', a, 'date', '2026-12-04', 'status', 'tiny', 'level', 1));
  if (select level from super_day.habit_logs where habit_id = a and date = '2026-12-04') <> 1 then raise exception 'Level update wrong'; end if;
  -- Lần tích không kèm mức (bản cũ) vẫn ghi được, mức để trống.
  perform super_day.mutate(gen_random_uuid(), 'habit-log', jsonb_build_object('habit_id', a, 'date', '2026-12-05', 'status', 'full'));
  if (select level from super_day.habit_logs where habit_id = a and date = '2026-12-05') is not null then raise exception 'Old log got a level'; end if;
  begin perform super_day.mutate(gen_random_uuid(), 'habit-log', jsonb_build_object('habit_id', a, 'date', '2026-12-06', 'status', 'full', 'level', 1)); raise exception 'Level 1 with full accepted';
  exception when raise_exception then if sqlerrm <> 'Mức tích không hợp lệ.' then raise; end if; end;
  begin perform super_day.mutate(gen_random_uuid(), 'habit-log', jsonb_build_object('habit_id', b, 'date', '2026-12-06', 'status', 'kept', 'level', 3)); raise exception 'Level on break accepted';
  exception when raise_exception then if sqlerrm <> 'Mức tích không hợp lệ.' then raise; end if; end;
  r := super_day.mutate(op, 'habit-review', jsonb_build_object('habit_id', a, 'date', '2026-12-06', 'kind', 'weekly', 'answers', '[5,6,6,4]'::jsonb));
  if r->'answers' <> '[5,6,6,4]'::jsonb or r ? 'user_id' then raise exception 'Review wrong: %', r; end if;
  perform super_day.mutate(op, 'habit-review', jsonb_build_object('habit_id', a, 'date', '2026-12-06', 'kind', 'weekly', 'answers', '[1,1,1,1]'::jsonb));
  if (select answers from super_day.habit_reviews where habit_id = a) <> '{5,6,6,4}' then raise exception 'Review replay applied twice'; end if;
  perform super_day.mutate(gen_random_uuid(), 'habit-review', jsonb_build_object('habit_id', a, 'date', '2026-12-06', 'kind', 'weekly', 'answers', '[6,6,6,6]'::jsonb));
  if (select count(*) from super_day.habit_reviews where habit_id = a) <> 1 then raise exception 'Review not upserted'; end if;
  perform super_day.mutate(gen_random_uuid(), 'habit-review', jsonb_build_object('habit_id', b, 'date', '2026-12-06', 'kind', 'weekly', 'kept', false));
  perform super_day.mutate(gen_random_uuid(), 'habit-review', jsonb_build_object('habit_id', a, 'date', '2026-12-06', 'kind', 'milestone', 'answers', '[7,7,6,6]'::jsonb));
  begin perform super_day.mutate(gen_random_uuid(), 'habit-review', jsonb_build_object('habit_id', a, 'date', '2026-12-07', 'kind', 'weekly', 'answers', '[8,1,1,1]'::jsonb)); raise exception 'Answer 8 accepted'; exception when check_violation then null; end;
  begin perform super_day.mutate(gen_random_uuid(), 'habit-review', jsonb_build_object('habit_id', a, 'date', '2026-12-07', 'kind', 'weekly', 'answers', '[5,5,5]'::jsonb)); raise exception 'Three answers accepted'; exception when check_violation then null; end;
  begin perform super_day.mutate(gen_random_uuid(), 'habit-review', jsonb_build_object('habit_id', a, 'date', '2026-12-07', 'kind', 'monthly', 'kept', true)); raise exception 'Bad review kind accepted';
  exception when raise_exception then if sqlerrm <> 'Loại rà soát không hợp lệ.' then raise; end if; end;
  begin perform super_day.mutate(gen_random_uuid(), 'habit-review', jsonb_build_object('habit_id', a, 'date', '2026-12-07', 'kind', 'weekly')); raise exception 'Empty review accepted';
  exception when raise_exception then if sqlerrm not like 'Rà soát cần%' then raise; end if; end;
  begin perform super_day.mutate(gen_random_uuid(), 'habit-review', jsonb_build_object('habit_id', a, 'date', (current_date + 3)::text, 'kind', 'weekly', 'kept', true)); raise exception 'Future review accepted';
  exception when raise_exception then if sqlerrm not like 'Chưa rà soát được%' then raise; end if; end;
  begin insert into super_day.habit_reviews(user_id, habit_id, date, kind, kept) values (auth.uid(), a, '2026-12-08', 'weekly', true); raise exception 'Direct review write accepted'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $$ begin
  if (select count(*) from super_day.habit_reviews) <> 0 then raise exception 'Cross-account review read'; end if;
  begin perform super_day.mutate(gen_random_uuid(), 'habit-review', '{"habit_id":"a0000000-0000-4000-8000-000000000001","date":"2026-12-06","kind":"weekly","kept":true}'); raise exception 'Cross-account review write';
  exception when raise_exception then if sqlerrm <> 'Không tìm thấy thói quen của bạn.' then raise; end if; end;
end $$;
-- Lát A (14/12/2026): điểm 1 đến 10, dưới 5 bắt buộc lý do, trạng thái suy ra từ điểm, ngày thành nếp.
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
do $$ declare r jsonb; a uuid := 'a0000000-0000-4000-8000-000000000001'; b uuid := 'a0000000-0000-4000-8000-000000000002'; begin
  r := super_day.mutate(gen_random_uuid(), 'habit-log', jsonb_build_object('habit_id', a, 'date', '2026-12-08', 'score', 8));
  if (r->>'score')::int is distinct from 8 or r->>'status' is distinct from 'full' or r->>'level' is not null then raise exception 'Score 8 wrong: %', r; end if;
  r := super_day.mutate(gen_random_uuid(), 'habit-log', jsonb_build_object('habit_id', a, 'date', '2026-12-08', 'score', 5, 'note', 'Bản nhỏ'));
  if r->>'status' <> 'tiny' or r->>'note' <> 'Bản nhỏ' then raise exception 'Score 5 wrong: %', r; end if;
  begin perform super_day.mutate(gen_random_uuid(), 'habit-log', jsonb_build_object('habit_id', a, 'date', '2026-12-09', 'score', 3)); raise exception 'Low score without reason accepted';
  exception when raise_exception then if sqlerrm <> 'Điểm dưới 5 cần ghi lý do.' then raise; end if; end;
  begin perform super_day.mutate(gen_random_uuid(), 'habit-log', jsonb_build_object('habit_id', a, 'date', '2026-12-09', 'score', 3, 'reason_tags', '["  "]'::jsonb, 'note', '   ')); raise exception 'Blank reason accepted';
  exception when raise_exception then if sqlerrm <> 'Điểm dưới 5 cần ghi lý do.' then raise; end if; end;
  r := super_day.mutate(gen_random_uuid(), 'habit-log', jsonb_build_object('habit_id', a, 'date', '2026-12-09', 'score', 3, 'reason_tags', '["Thiếu thời gian","Mệt, thiếu ngủ"]'::jsonb));
  if r->>'status' <> 'missed' or r->'reason_tags' <> '["Thiếu thời gian","Mệt, thiếu ngủ"]'::jsonb then raise exception 'Low score wrong: %', r; end if;
  r := super_day.mutate(gen_random_uuid(), 'habit-log', jsonb_build_object('habit_id', b, 'date', '2026-12-09', 'score', 2, 'note', 'Lướt điện thoại tới khuya'));
  if r->>'status' <> 'lapsed' then raise exception 'Break low score wrong: %', r; end if;
  r := super_day.mutate(gen_random_uuid(), 'habit-log', jsonb_build_object('habit_id', b, 'date', '2026-12-10', 'score', 9));
  if r->>'status' <> 'kept' then raise exception 'Break high score wrong: %', r; end if;
  begin perform super_day.mutate(gen_random_uuid(), 'habit-log', jsonb_build_object('habit_id', a, 'date', '2026-12-10', 'score', 11)); raise exception 'Score 11 accepted';
  exception when raise_exception then if sqlerrm <> 'Điểm phải từ 1 đến 10.' then raise; end if; end;
  -- Ghi lại bằng mức (bản cũ) thì xóa điểm, để hai kiểu không lẫn nhau.
  perform super_day.mutate(gen_random_uuid(), 'habit-log', jsonb_build_object('habit_id', a, 'date', '2026-12-09', 'status', 'full', 'level', 3));
  if (select score from super_day.habit_logs where habit_id = a and date = '2026-12-09') is not null then raise exception 'Level write kept score'; end if;
  perform super_day.mutate(gen_random_uuid(), 'habit-log', jsonb_build_object('habit_id', a, 'date', '2026-12-09', 'status', null));
  r := super_day.mutate(gen_random_uuid(), 'habit', jsonb_build_object('id', b, 'patch', '{"zone":"foundation","graduated_on":"2026-12-10"}'::jsonb));
  if r->>'graduated_on' <> '2026-12-10' or r->>'zone' <> 'foundation' then raise exception 'Graduation date wrong: %', r; end if;
end $$;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
do $$ begin
  perform super_day.mutate(gen_random_uuid(), 'habit-delete', '{"id":"a0000000-0000-4000-8000-000000000001"}');
end $$;
reset role;
do $$ begin
  if exists(select 1 from super_day.habit_logs where habit_id = 'a0000000-0000-4000-8000-000000000001') then raise exception 'Logs kept after habit delete'; end if;
  if exists(select 1 from super_day.habit_reviews where habit_id = 'a0000000-0000-4000-8000-000000000001') then raise exception 'Reviews kept after habit delete'; end if;
end $$;
-- Trợ lý AI (23/12/2026): bảng coach_reports chỉ đọc cho chính chủ, ghi qua save_coach_report, tối đa 12 báo cáo mỗi ngày.
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
do $$ declare r jsonb; rid uuid; begin
  r := super_day.save_coach_report('all', 'review', '', 'gpt-test', '{"summary":"Tuần này ổn.","actions":[{"type":"note"}]}'::jsonb);
  rid := (r->>'id')::uuid;
  if r->>'scope' <> 'all' or r->>'mode' <> 'review' or r->>'generated_on' is null then raise exception 'Coach report wrong: %', r; end if;
  if (select count(*) from super_day.coach_reports) <> 1 then raise exception 'Coach report not readable by owner'; end if;
  r := super_day.mark_coach_applied(rid, 0);
  r := super_day.mark_coach_applied(rid, 0);
  r := super_day.mark_coach_applied(rid, 2);
  if r->'applied' <> '[0,2]'::jsonb then raise exception 'Applied marks wrong: %', r; end if;
  begin perform super_day.mark_coach_applied(rid, 99); raise exception 'Bad action index accepted'; exception when raise_exception then if sqlerrm = 'Bad action index accepted' then raise; end if; end;
  begin perform super_day.save_coach_report('bậy', 'review', '', '', '{}'::jsonb); raise exception 'Bad scope accepted'; exception when check_violation then null; end;
  begin insert into super_day.coach_reports(user_id, generated_on, report) values (auth.uid(), current_date, '{}'); raise exception 'Direct coach write accepted'; exception when insufficient_privilege then null; end;
  for i in 1..11 loop perform super_day.save_coach_report('all', 'ask', 'câu hỏi', '', '{"answer":"x"}'::jsonb); end loop;
  begin perform super_day.save_coach_report('all', 'review', '', '', '{}'::jsonb); raise exception 'Daily cap missed'; exception when raise_exception then if sqlerrm = 'Daily cap missed' then raise; end if; end;
end $$;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $$ begin
  if (select count(*) from super_day.coach_reports) <> 0 then raise exception 'Cross-account coach report read'; end if;
end $$;
reset role;
-- Nhắc báo cáo tuần của Trợ lý (23/12/2026): có sẵn mặc định tắt 20:00, chỉ tạo việc vào Chủ nhật giờ địa phương, bật tắt qua mutate.
do $$ begin
  if (select count(*) from super_day.reminder_settings where kind = 'coach_week' and not enabled and time = '20:00'::time) <> 3 then raise exception 'coach_week phải có sẵn, tắt, 20:00 cho cả ba tài khoản thử'; end if;
end $$;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
set local role authenticated;
select super_day.mutate(gen_random_uuid(), 'profile', '{"patch":{"timezone":"Asia/Ho_Chi_Minh"}}');
select super_day.mutate(gen_random_uuid(), 'reminder', '{"kind":"coach_week","patch":{"enabled":true}}');
reset role;
set local role service_role;
do $$ begin
  -- 7/11/2026 là thứ Bảy, 8/11 là Chủ nhật, 9/11 là thứ Hai. 20:00 giờ Việt Nam = 13:00 UTC.
  perform super_day.claim_due_reminders('2026-11-07 13:01:00+00');
  perform super_day.claim_due_reminders('2026-11-09 13:01:00+00');
  if exists (select 1 from super_day.notification_jobs where kind = 'coach_week') then raise exception 'coach_week tạo việc ngoài Chủ nhật'; end if;
  perform super_day.claim_due_reminders('2026-11-08 12:59:00+00');
  if exists (select 1 from super_day.notification_jobs where kind = 'coach_week') then raise exception 'coach_week gửi sớm trước 20:00'; end if;
  perform super_day.claim_due_reminders('2026-11-08 13:01:00+00');
  if (select count(*) from super_day.notification_jobs where kind = 'coach_week' and user_id = '11111111-1111-4111-8111-111111111111' and local_date = '2026-11-08') <> 1 then raise exception 'coach_week Chủ nhật 20:00 không tạo việc'; end if;
  if exists (select 1 from super_day.notification_jobs where kind = 'coach_week' and user_id = '22222222-2222-4222-8222-222222222222') then raise exception 'Tài khoản đang tắt coach_week vẫn nhận nhắc'; end if;
  perform super_day.claim_due_reminders('2026-11-08 13:02:00+00');
  if (select count(*) from super_day.notification_jobs where kind = 'coach_week') <> 1 then raise exception 'coach_week bị nhắc hai lần'; end if;
end $$;
reset role;
-- Ghi chú (26/12/2026): chỉ chính chủ đọc, ghi qua save_note, gửi lại không nhân đôi, sửa đè từ máy khác thì báo xung đột.
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
do $$ declare r jsonb; m uuid := gen_random_uuid(); a uuid := 'b0000000-0000-4000-8000-000000000001'; begin
  r := super_day.save_note(m, jsonb_build_object('id', a, 'patch', '{"date":"2026-12-26","body":"  Đừng bao giờ giải thích. ","created_at":"2999-01-01T00:00:00Z"}'::jsonb));
  if r->>'body' <> 'Đừng bao giờ giải thích.' or r->>'label' <> '' or (r->>'created_at')::timestamptz > now() then raise exception 'Note insert wrong: %', r; end if;
  if super_day.save_note(m, jsonb_build_object('id', a, 'patch', '{"body":"khác"}'::jsonb)) <> r then raise exception 'Replayed note mutation changed data'; end if;
  if (select count(*) from super_day.notes) <> 1 then raise exception 'Note not readable by owner'; end if;
  r := super_day.save_note(gen_random_uuid(), jsonb_build_object('id', a, 'patch', '{"label":"quote","starred":true,"read_on":"2026-12-27"}'::jsonb));
  if r->>'label' <> 'quote' or r->>'starred' <> 'true' or r->>'read_on' <> '2026-12-27' or r->>'body' <> 'Đừng bao giờ giải thích.' then raise exception 'Note patch wrong: %', r; end if;
  begin perform super_day.save_note(gen_random_uuid(), jsonb_build_object('id', a, 'patch', '{"body":"mới"}'::jsonb, 'expected', '{"body":"cũ"}'::jsonb)); raise exception 'Stale note edit accepted'; exception when serialization_failure then null; end;
  begin perform super_day.save_note(gen_random_uuid(), jsonb_build_object('id', a, 'patch', '{"body":"   "}'::jsonb)); raise exception 'Empty note accepted'; exception when check_violation then null; end;
  begin perform super_day.save_note(gen_random_uuid(), jsonb_build_object('id', a, 'patch', '{"label":"x"}'::jsonb)); raise exception 'Bad label accepted'; exception when check_violation then null; end;
  begin perform super_day.save_note(gen_random_uuid(), jsonb_build_object('id', a, 'patch', '{"user_id":"x"}'::jsonb)); raise exception 'Bad field accepted'; exception when raise_exception then if sqlerrm = 'Bad field accepted' then raise; end if; end;
  begin insert into super_day.notes(id, user_id, date, body) values (gen_random_uuid(), auth.uid(), current_date, 'x'); raise exception 'Direct note write accepted'; exception when insufficient_privilege then null; end;
  r := super_day.save_note(gen_random_uuid(), jsonb_build_object('id', a, 'patch', '{"deleted":true}'::jsonb));
  r := super_day.save_note(gen_random_uuid(), jsonb_build_object('id', a, 'patch', '{"deleted":false}'::jsonb));
  if r->>'deleted' <> 'false' or r->>'starred' <> 'true' then raise exception 'Note undo lost data: %', r; end if;
end $$;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $$ begin
  if (select count(*) from super_day.notes) <> 0 then raise exception 'Cross-account note read'; end if;
  perform super_day.save_note(gen_random_uuid(), '{"id":"b0000000-0000-4000-8000-000000000001","patch":{"date":"2026-12-26","body":"của người khác"}}');
end $$;
reset role;
do $$ begin
  if (select body from super_day.notes where user_id = '11111111-1111-4111-8111-111111111111') <> 'Đừng bao giờ giải thích.' then raise exception 'Another account changed my note'; end if;
end $$;
rollback;
