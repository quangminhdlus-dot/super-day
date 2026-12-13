-- Lát 1 Nhịp sống (hướng A1, anh chốt 13/12/2026 10:09): hai tầng sức và Hôm nay chia theo buổi.
-- Chỉ THÊM: vùng mới 'rhythm' (Việc nhẹ trong nhịp, không chiếm khe), cột part_of_day (buổi) và day_order (thứ tự trong buổi).
-- Không sửa và không xóa dòng nào đang có, trừ việc điền buổi cho cột mới của 9 thói quen trùng tên bộ mẫu.
do $zone$
declare v_name text;
begin
  -- Bỏ ràng buộc vùng cũ theo nội dung (không phụ thuộc tên), rồi đặt ràng buộc mới có thêm 'rhythm'.
  for v_name in select c.conname from pg_catalog.pg_constraint c
                 where c.conrelid = 'super_day.habits'::regclass and c.contype = 'c'
                   and pg_catalog.pg_get_constraintdef(c.oid) like '%zone%' loop
    execute format('alter table super_day.habits drop constraint %I', v_name);
  end loop;
end
$zone$;
alter table super_day.habits add constraint habits_zone_check check (zone in ('slot', 'rhythm', 'foundation', 'queue'));
alter table super_day.habits add column part_of_day text not null default 'day' check (part_of_day in ('morning', 'day', 'evening'));
alter table super_day.habits add column day_order integer not null default 0 check (day_order >= 0);

-- Điền buổi cho thói quen trùng tên bộ mẫu, để màn Hôm nay đặt đúng buổi ngay sau khi nâng cấp.
update super_day.habits set part_of_day = 'morning', day_order = 0 where name in ('Nhịp ngủ và dậy');
update super_day.habits set part_of_day = 'morning', day_order = 1 where name in ('Cốc nước ấm buổi sáng');
update super_day.habits set part_of_day = 'day', day_order = 10 where name in ('Ngủ trưa 20 phút');
update super_day.habits set part_of_day = 'day', day_order = 11 where name in ('Vận động 30 phút');
update super_day.habits set part_of_day = 'evening', day_order = 20 where name in ('Viết Việc số 1 cho ngày mai');
update super_day.habits set part_of_day = 'evening', day_order = 21 where name in ('Học tiếng Anh', 'Thiền tử tế với chính mình');
update super_day.habits set part_of_day = 'evening', day_order = 22 where name in ('Tắm nước ấm trước khi ngủ');
update super_day.habits set part_of_day = 'evening', day_order = 23 where name in ('Điện thoại ngủ ngoài phòng');

create or replace function super_day.apply_lifestyle_mutation(u uuid, p_kind text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  result jsonb;
  h super_day.habits;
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
  insert into super_day.lifestyle_settings(user_id) values (u) on conflict do nothing;
  select max_slots into limit_slots from super_day.lifestyle_settings where user_id = u;
  if p_kind = 'habit' then
    hid := (p_payload->>'id')::uuid;
    if hid is null then raise exception 'Thiếu mã thói quen.'; end if;
    select * into h from super_day.habits where user_id = u and id = hid;
    base := case when found then to_jsonb(h) else jsonb_build_object('name', '', 'kind', 'build', 'zone', 'queue',
      'position', coalesce((select max(position) + 1 from super_day.habits where user_id = u and zone = coalesce(patch->>'zone', 'queue')), 0),
      'cue', '', 'full_version', '', 'tiny_version', '', 'reward', '', 'why', '', 'days', '[1,2,3,4,5,6,7]'::jsonb, 'slot_started_on', null, 'part_of_day', 'day',
      'day_order', coalesce((select max(day_order) + 1 from super_day.habits where user_id = u), 0)) end;
    for k in select jsonb_object_keys(patch) loop
      if k not in ('name', 'kind', 'zone', 'position', 'cue', 'full_version', 'tiny_version', 'reward', 'why', 'days', 'slot_started_on', 'part_of_day', 'day_order') then raise exception 'Trường thói quen không hợp lệ.'; end if;
      if expected ? k and base->k is distinct from expected->k then raise exception 'CONFLICT: Thói quen đã thay đổi trên thiết bị khác.' using errcode = '40001'; end if;
    end loop;
    -- Entering the building slots respects the account's slot limit (SPEC P1.1).
    if patch->>'zone' = 'slot' and base->>'zone' is distinct from 'slot' then
      select count(*) into in_slot from super_day.habits where user_id = u and zone = 'slot';
      if in_slot >= limit_slots then raise exception 'Khe đang xây đã đủ % thói quen.', limit_slots; end if;
      if not patch ? 'slot_started_on' then
        patch := patch || jsonb_build_object('slot_started_on', (select (now() at time zone p.timezone)::date from super_day.profiles p where p.id = u));
      end if;
    end if;
    if patch ? 'zone' and base->>'zone' is distinct from patch->>'zone' and not patch ? 'position' then
      patch := patch || jsonb_build_object('position', coalesce((select max(position) + 1 from super_day.habits where user_id = u and zone = patch->>'zone'), 0));
    end if;
    base := base || patch;
    insert into super_day.habits(id, user_id, name, kind, zone, position, cue, full_version, tiny_version, reward, why, days, slot_started_on, part_of_day, day_order)
      values (hid, u, trim(base->>'name'), base->>'kind', base->>'zone', (base->>'position')::integer, base->>'cue', base->>'full_version',
        base->>'tiny_version', base->>'reward', base->>'why',
        array(select distinct x::smallint from jsonb_array_elements_text(base->'days') x order by 1), (base->>'slot_started_on')::date,
        base->>'part_of_day', (base->>'day_order')::integer)
      on conflict (id) do update set name = excluded.name, kind = excluded.kind, zone = excluded.zone, position = excluded.position,
        cue = excluded.cue, full_version = excluded.full_version, tiny_version = excluded.tiny_version, reward = excluded.reward,
        why = excluded.why, days = excluded.days, slot_started_on = excluded.slot_started_on,
        part_of_day = excluded.part_of_day, day_order = excluded.day_order, updated_at = now()
      where habits.user_id = u
      returning to_jsonb(habits.*) into result;
    if result is null then raise exception 'Không tìm thấy thói quen của bạn.'; end if;
  elsif p_kind = 'habit-delete' then
    delete from super_day.habits where user_id = u and id = (p_payload->>'id')::uuid;
    result := '{}'::jsonb;
  elsif p_kind = 'habit-order' then
    zone_name := p_payload->>'zone';
    if zone_name not in ('slot', 'rhythm', 'foundation', 'queue') then raise exception 'Vùng thói quen không hợp lệ.'; end if;
    select array_agg(x::uuid) into ids from jsonb_array_elements_text(p_payload->'ids') x;
    -- Ids from another account or another zone are ignored rather than moved.
    for i in 1 .. coalesce(array_length(ids, 1), 0) loop
      update super_day.habits set position = i - 1, updated_at = now() where user_id = u and id = ids[i] and zone = zone_name;
    end loop;
    select coalesce(jsonb_agg(jsonb_build_object('id', id, 'position', position) order by position), '[]'::jsonb) into result
      from super_day.habits where user_id = u and zone = zone_name;
  elsif p_kind = 'lifestyle' then
    for k in select jsonb_object_keys(patch) loop
      if k not in ('max_slots', 'wake_time') then raise exception 'Trường cài đặt Nếp sống không hợp lệ.'; end if;
    end loop;
    if patch ? 'max_slots' then
      select count(*) into in_slot from super_day.habits where user_id = u and zone = 'slot';
      if (patch->>'max_slots')::integer < in_slot then
        raise exception 'Đang có % thói quen trong khe. Hãy đưa bớt về hàng chờ trước khi giảm số khe.', in_slot;
      end if;
    end if;
    update super_day.lifestyle_settings set
      max_slots = coalesce((patch->>'max_slots')::smallint, max_slots),
      wake_time = case when patch ? 'wake_time' then (patch->>'wake_time')::time else wake_time end,
      updated_at = now()
      where user_id = u returning to_jsonb(lifestyle_settings.*) into result;
  elsif p_kind = 'habit-log' then
    -- Đợt A: một lần tích mỗi thói quen mỗi ngày. status null là bỏ tích.
    hid := (p_payload->>'habit_id')::uuid;
    select * into h from super_day.habits where user_id = u and id = hid;
    if not found then raise exception 'Không tìm thấy thói quen của bạn.'; end if;
    log_date := (p_payload->>'date')::date;
    if log_date is null then raise exception 'Thiếu ngày tích.'; end if;
    if log_date > (select (now() at time zone p.timezone)::date from super_day.profiles p where p.id = u) then raise exception 'Chưa tích được cho ngày sau hôm nay.'; end if;
    log_status := nullif(p_payload->>'status', '');
    if log_status is null then
      delete from super_day.habit_logs where user_id = u and habit_id = hid and date = log_date;
      result := jsonb_build_object('habit_id', hid, 'date', log_date, 'status', null);
    else
      if (h.kind = 'build' and log_status not in ('full', 'tiny', 'missed')) or (h.kind = 'break' and log_status not in ('kept', 'lapsed')) then
        raise exception 'Trạng thái tích không hợp với kiểu thói quen.';
      end if;
      insert into super_day.habit_logs(user_id, habit_id, date, status) values (u, hid, log_date, log_status)
        on conflict (user_id, habit_id, date) do update set status = excluded.status, updated_at = now()
        returning to_jsonb(habit_logs.*) - 'user_id' into result;
    end if;
  end if;
  return result;
end; $$;
revoke all on function super_day.apply_lifestyle_mutation(uuid, text, jsonb) from public, anon, authenticated;
notify pgrst, 'reload schema';
