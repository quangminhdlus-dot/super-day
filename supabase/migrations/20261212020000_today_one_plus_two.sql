-- P1 đợt 2: màn Hôm nay kiểu "1 + 2" (SPEC P1.10).
-- Chỉ thêm cột; dữ liệu cũ giữ nguyên. Ô 1 là Việc số 1 (có câu "nếu… thì…"),
-- ô 2 và 3 là Việc nhỏ hoặc lời nhắc (có giờ nhắc). Cột slot 1–3 giữ nguyên.
alter table public.tasks
  add column if_then text not null default '' check (char_length(if_then) <= 1000),
  add column remind_time time;
alter table public.tasks
  add constraint tasks_if_then_first_slot check (slot = 1 or if_then = ''),
  add constraint tasks_remind_time_small_slots check (slot <> 1 or remind_time is null);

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
  else raise exception 'Thao tác không hợp lệ.';
  end if;
  insert into public.mutation_receipts(user_id, mutation_id, result) values (u, p_mutation_id, result);
  return result;
end; $$;
