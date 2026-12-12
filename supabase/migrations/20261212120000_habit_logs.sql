-- Đợt A (thay kế hoạch đợt 3, 4): Nhịp sống trong màn Hôm nay, tích mỗi ngày và tỉ lệ tuần.
-- Chỉ thêm bảng habit_logs và thêm loại 'habit-log' vào RPC mutate; bảng và dữ liệu cũ không đổi.
create table public.habit_logs (
  user_id uuid not null,
  habit_id uuid not null,
  date date not null,
  -- Xây: full = làm bản đầy đủ, tiny = làm bản nhỏ nhất (vẫn tính đạt), missed = chưa làm. Bỏ: kept = giữ được, lapsed = lỡ.
  status text not null check (status in ('full', 'tiny', 'missed', 'kept', 'lapsed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, habit_id, date),
  foreign key (user_id, habit_id) references public.habits(user_id, id) on delete cascade
);
create index habit_logs_user_date on public.habit_logs(user_id, date);
alter table public.habit_logs enable row level security;
create policy own_habit_logs on public.habit_logs for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.habit_logs from anon, authenticated;
grant select on public.habit_logs to authenticated;
grant all on public.habit_logs to service_role;

create or replace function public.apply_lifestyle_mutation(u uuid, p_kind text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  result jsonb;
  h public.habits;
  base jsonb;
  patch jsonb := coalesce(p_payload->'patch', '{}'::jsonb);
  expected jsonb := coalesce(p_payload->'expected', '{}'::jsonb);
  k text;
  limit_slots integer;
  in_slot integer;
  hid uuid;
  ids uuid[];
  i integer;
  zone_name text;
  log_date date;
  log_status text;
begin
  insert into public.lifestyle_settings(user_id) values (u) on conflict do nothing;
  select max_slots into limit_slots from public.lifestyle_settings where user_id = u;
  if p_kind = 'habit' then
    hid := (p_payload->>'id')::uuid;
    if hid is null then raise exception 'Thiếu mã thói quen.'; end if;
    select * into h from public.habits where user_id = u and id = hid;
    base := case when found then to_jsonb(h) else jsonb_build_object('name', '', 'kind', 'build', 'zone', 'queue',
      'position', coalesce((select max(position) + 1 from public.habits where user_id = u and zone = coalesce(patch->>'zone', 'queue')), 0),
      'cue', '', 'full_version', '', 'tiny_version', '', 'reward', '', 'why', '', 'days', '[1,2,3,4,5,6,7]'::jsonb, 'slot_started_on', null) end;
    for k in select jsonb_object_keys(patch) loop
      if k not in ('name', 'kind', 'zone', 'position', 'cue', 'full_version', 'tiny_version', 'reward', 'why', 'days', 'slot_started_on') then raise exception 'Trường thói quen không hợp lệ.'; end if;
      if expected ? k and base->k is distinct from expected->k then raise exception 'CONFLICT: Thói quen đã thay đổi trên thiết bị khác.' using errcode = '40001'; end if;
    end loop;
    -- Entering the building slots respects the account's slot limit (SPEC P1.1).
    if patch->>'zone' = 'slot' and base->>'zone' is distinct from 'slot' then
      select count(*) into in_slot from public.habits where user_id = u and zone = 'slot';
      if in_slot >= limit_slots then raise exception 'Khe đang xây đã đủ % thói quen.', limit_slots; end if;
      if not patch ? 'slot_started_on' then
        patch := patch || jsonb_build_object('slot_started_on', (select (now() at time zone p.timezone)::date from public.profiles p where p.id = u));
      end if;
    end if;
    if patch ? 'zone' and base->>'zone' is distinct from patch->>'zone' and not patch ? 'position' then
      patch := patch || jsonb_build_object('position', coalesce((select max(position) + 1 from public.habits where user_id = u and zone = patch->>'zone'), 0));
    end if;
    base := base || patch;
    insert into public.habits(id, user_id, name, kind, zone, position, cue, full_version, tiny_version, reward, why, days, slot_started_on)
      values (hid, u, trim(base->>'name'), base->>'kind', base->>'zone', (base->>'position')::integer, base->>'cue', base->>'full_version',
        base->>'tiny_version', base->>'reward', base->>'why',
        array(select distinct x::smallint from jsonb_array_elements_text(base->'days') x order by 1), (base->>'slot_started_on')::date)
      on conflict (id) do update set name = excluded.name, kind = excluded.kind, zone = excluded.zone, position = excluded.position,
        cue = excluded.cue, full_version = excluded.full_version, tiny_version = excluded.tiny_version, reward = excluded.reward,
        why = excluded.why, days = excluded.days, slot_started_on = excluded.slot_started_on, updated_at = now()
      where habits.user_id = u
      returning to_jsonb(habits.*) into result;
    if result is null then raise exception 'Không tìm thấy thói quen của bạn.'; end if;
  elsif p_kind = 'habit-delete' then
    delete from public.habits where user_id = u and id = (p_payload->>'id')::uuid;
    result := '{}'::jsonb;
  elsif p_kind = 'habit-order' then
    zone_name := p_payload->>'zone';
    if zone_name not in ('slot', 'foundation', 'queue') then raise exception 'Vùng thói quen không hợp lệ.'; end if;
    select array_agg(x::uuid) into ids from jsonb_array_elements_text(p_payload->'ids') x;
    -- Ids from another account or another zone are ignored rather than moved.
    for i in 1 .. coalesce(array_length(ids, 1), 0) loop
      update public.habits set position = i - 1, updated_at = now() where user_id = u and id = ids[i] and zone = zone_name;
    end loop;
    select coalesce(jsonb_agg(jsonb_build_object('id', id, 'position', position) order by position), '[]'::jsonb) into result
      from public.habits where user_id = u and zone = zone_name;
  elsif p_kind = 'lifestyle' then
    for k in select jsonb_object_keys(patch) loop
      if k not in ('max_slots', 'wake_time') then raise exception 'Trường cài đặt Nếp sống không hợp lệ.'; end if;
    end loop;
    if patch ? 'max_slots' then
      select count(*) into in_slot from public.habits where user_id = u and zone = 'slot';
      if (patch->>'max_slots')::integer < in_slot then
        raise exception 'Đang có % thói quen trong khe. Hãy đưa bớt về hàng chờ trước khi giảm số khe.', in_slot;
      end if;
    end if;
    update public.lifestyle_settings set
      max_slots = coalesce((patch->>'max_slots')::smallint, max_slots),
      wake_time = case when patch ? 'wake_time' then (patch->>'wake_time')::time else wake_time end,
      updated_at = now()
      where user_id = u returning to_jsonb(lifestyle_settings.*) into result;
  elsif p_kind = 'habit-log' then
    -- Đợt A: một lần tích mỗi thói quen mỗi ngày. status null là bỏ tích.
    hid := (p_payload->>'habit_id')::uuid;
    select * into h from public.habits where user_id = u and id = hid;
    if not found then raise exception 'Không tìm thấy thói quen của bạn.'; end if;
    log_date := (p_payload->>'date')::date;
    if log_date is null then raise exception 'Thiếu ngày tích.'; end if;
    if log_date > (select (now() at time zone p.timezone)::date from public.profiles p where p.id = u) then raise exception 'Chưa tích được cho ngày sau hôm nay.'; end if;
    log_status := nullif(p_payload->>'status', '');
    if log_status is null then
      delete from public.habit_logs where user_id = u and habit_id = hid and date = log_date;
      result := jsonb_build_object('habit_id', hid, 'date', log_date, 'status', null);
    else
      if (h.kind = 'build' and log_status not in ('full', 'tiny', 'missed')) or (h.kind = 'break' and log_status not in ('kept', 'lapsed')) then
        raise exception 'Trạng thái tích không hợp với kiểu thói quen.';
      end if;
      insert into public.habit_logs(user_id, habit_id, date, status) values (u, hid, log_date, log_status)
        on conflict (user_id, habit_id, date) do update set status = excluded.status, updated_at = now()
        returning to_jsonb(habit_logs.*) - 'user_id' into result;
    end if;
  end if;
  return result;
end; $$;
revoke all on function public.apply_lifestyle_mutation(uuid, text, jsonb) from public, anon, authenticated;

create or replace function public.mutate(p_mutation_id uuid, p_kind text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid();
  result jsonb;
  t public.tasks;
  d public.days;
  base jsonb;
  patch jsonb := coalesce(p_payload->'patch', '{}'::jsonb);
  expected jsonb := coalesce(p_payload->'expected', '{}'::jsonb);
  k text;
  target date;
  s integer;
begin
  if u is null or not exists (select 1 from auth.users where id = u and email_confirmed_at is not null) then
    raise exception 'Cần đăng nhập bằng email đã xác minh.' using errcode = '42501';
  end if;
  if p_mutation_id is null then raise exception 'Thiếu mã thao tác.'; end if;
  -- Serialize writes for each account, including concurrent requests from different devices.
  perform pg_advisory_xact_lock(hashtextextended(u::text, 0));
  select r.result into result from public.mutation_receipts r where r.user_id = u and r.mutation_id = p_mutation_id;
  if found then return result; end if;
  if p_kind = 'task' then
    target := (p_payload->>'date')::date; s := (p_payload->>'slot')::integer;
    if target is null or s is null or s not between 1 and 3 then raise exception 'Mỗi ngày có tối đa ba vị trí.'; end if;
    select * into t from public.tasks where user_id = u and date = target and slot = s;
    base := case when found then to_jsonb(t) else '{"title":"","completed":false,"reason":"","if_then":"","remind_time":null}'::jsonb end;
    for k in select jsonb_object_keys(patch) loop
      if k not in ('title', 'completed', 'reason', 'if_then', 'remind_time') then raise exception 'Trường công việc không hợp lệ.'; end if;
      if expected ? k and base->k is distinct from expected->k then raise exception 'CONFLICT: Nội dung đã thay đổi trên thiết bị khác.' using errcode = '40001'; end if;
    end loop;
    base := base || patch;
    -- "1 + 2": only Việc số 1 has an if-then plan; only the two small tasks have a reminder time.
    if s = 1 and base->>'remind_time' is not null then raise exception 'Việc số 1 không có giờ nhắc riêng.'; end if;
    if s <> 1 and coalesce(base->>'if_then', '') <> '' then raise exception 'Câu "nếu… thì…" chỉ dành cho Việc số 1.'; end if;
    if trim(coalesce(base->>'title', '')) = '' then
      if t.id is not null and exists(select 1 from public.tasks where user_id = u and previous_task_id = t.id) then raise exception 'Công việc đã chuyển ngày cần được giữ lại trong lịch sử.'; end if;
      delete from public.tasks where user_id = u and date = target and slot = s;
      result := '{}'::jsonb;
    else
      insert into public.days(user_id, date) values (u, target) on conflict do nothing;
      insert into public.tasks(id, user_id, date, slot, title, completed, reason, if_then, remind_time)
        values (coalesce(t.id, (p_payload->>'id')::uuid, gen_random_uuid()), u, target, s, trim(base->>'title'), (base->>'completed')::boolean, base->>'reason',
          coalesce(base->>'if_then', ''), (base->>'remind_time')::time)
        on conflict (user_id, date, slot) do update set title = excluded.title, completed = excluded.completed, reason = excluded.reason,
          if_then = excluded.if_then, remind_time = excluded.remind_time
        returning to_jsonb(tasks.*) into result;
    end if;
  elsif p_kind = 'day' then
    target := (p_payload->>'date')::date;
    select * into d from public.days where user_id = u and date = target;
    base := case when found then to_jsonb(d) else '{"reflection":"","closed_at":null}'::jsonb end;
    for k in select jsonb_object_keys(patch) loop
      if k not in ('reflection', 'closed_at') then raise exception 'Trường ngày không hợp lệ.'; end if;
      if expected ? k and base->k is distinct from expected->k then raise exception 'CONFLICT: Ghi chép đã thay đổi trên thiết bị khác.' using errcode = '40001'; end if;
    end loop;
    base := base || patch;
    insert into public.days(user_id, date, reflection, closed_at) values (u, target, base->>'reflection', (base->>'closed_at')::timestamptz)
      on conflict (user_id, date) do update set reflection = excluded.reflection, closed_at = excluded.closed_at returning to_jsonb(days.*) into result;
  elsif p_kind = 'carry' then
    select * into t from public.tasks where user_id = u and id = (p_payload->>'id')::uuid;
    if not found then raise exception 'Không tìm thấy công việc của bạn.'; end if;
    target := (p_payload->>'target')::date;
    if t.completed then raise exception 'Chỉ chuyển công việc chưa hoàn thành.'; end if;
    if target is null or target <= t.date then raise exception 'Hãy chọn một ngày sau ngày gốc.'; end if;
    if exists (select 1 from public.tasks where user_id = u and previous_task_id = t.id) then raise exception 'Công việc này đã được chuyển ngày.'; end if;
    -- Việc số 1 prefers slot 1; a small task prefers the small slots so it does not become Việc số 1.
    select n into s from unnest(case when t.slot = 1 then array[1,2,3] else array[2,3,1] end) with ordinality o(n, pos)
      where not exists(select 1 from public.tasks where user_id = u and date = target and slot = o.n) order by pos limit 1;
    if s is null then raise exception 'Ngày mới đã có đủ ba công việc.'; end if;
    insert into public.days(user_id, date) values (u, target) on conflict do nothing;
    -- The if-then plan follows only into slot 1; a reminder time belongs to its original day.
    insert into public.tasks(user_id, date, slot, title, chain_id, previous_task_id, carry_count, reason, if_then)
      values (u, target, s, t.title, t.chain_id, t.id, t.carry_count + 1, t.reason, case when s = 1 then t.if_then else '' end) returning to_jsonb(tasks.*) into result;
  elsif p_kind = 'profile' then
    for k in select jsonb_object_keys(patch) loop
      if k not in ('display_name', 'timezone') then raise exception 'Trường hồ sơ không hợp lệ.'; end if;
    end loop;
    if patch ? 'timezone' and not exists(select 1 from pg_timezone_names where name = patch->>'timezone') then raise exception 'Múi giờ không hợp lệ.'; end if;
    update public.profiles set display_name = coalesce(patch->>'display_name', display_name), timezone = coalesce(patch->>'timezone', timezone) where id = u returning to_jsonb(profiles.*) into result;
  elsif p_kind = 'reminder' then
    for k in select jsonb_object_keys(patch) loop
      if k not in ('time', 'enabled') then raise exception 'Trường nhắc nhở không hợp lệ.'; end if;
    end loop;
    update public.reminder_settings set time = coalesce((patch->>'time')::time, time), enabled = coalesce((patch->>'enabled')::boolean, enabled)
      where user_id = u and kind = p_payload->>'kind' returning to_jsonb(reminder_settings.*) into result;
    if not found then raise exception 'Loại nhắc nhở không hợp lệ.'; end if;
  elsif p_kind in ('habit', 'habit-delete', 'habit-order', 'lifestyle', 'habit-log') then
    -- Nếp sống (P1 đợt 3) shares this RPC's lock and receipt log, so offline replays apply once.
    result := public.apply_lifestyle_mutation(u, p_kind, p_payload);
  else raise exception 'Thao tác không hợp lệ.';
  end if;
  insert into public.mutation_receipts(user_id, mutation_id, result) values (u, p_mutation_id, result);
  return result;
end; $$;
