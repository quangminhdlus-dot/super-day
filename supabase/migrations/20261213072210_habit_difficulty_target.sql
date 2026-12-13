-- Hôm nay mới, lát 1 (anh chốt 13/12/2026 14:00 VN): độ khó Dễ, Vừa, Khó; mốc rèn luyện; giới hạn việc khó.
-- Chỉ THÊM ba cột và cập nhật hàm ghi thói quen. Không sửa, không xóa dòng nào; chỉ điền giá trị cho cột độ khó MỚI
-- theo cách gán anh đã đồng ý (câu 6 trang phác thảo): Nhịp ngủ và dậy, Vận động 30 phút, Học tiếng Anh là Khó;
-- Điện thoại ngủ ngoài phòng là Vừa; việc nhẹ trong nhịp và các mẫu nhẹ là Dễ; việc khác đang ở khe là Khó.
alter table super_day.habits add column difficulty smallint check (difficulty between 1 and 3);
alter table super_day.habits add column target_days smallint check (target_days between 1 and 365);
alter table super_day.lifestyle_settings add column max_hard smallint not null default 2 check (max_hard between 1 and 3);

update super_day.habits set difficulty = 3 where name in ('Nhịp ngủ và dậy', 'Vận động 30 phút', 'Học tiếng Anh');
update super_day.habits set difficulty = 2 where name in ('Điện thoại ngủ ngoài phòng');
update super_day.habits set difficulty = 1 where difficulty is null and (zone = 'rhythm' or name in ('Cốc nước ấm buổi sáng', 'Hơi thở tỏa sáng 5 phút', 'Thiền tầm nhìn 13 phút', 'Ra ánh sáng 10 phút', 'Ngủ trưa 20 phút', 'Viết Việc số 1 cho ngày mai', 'Thiền tử tế với chính mình', 'Tắm nước ấm trước khi ngủ'));
update super_day.habits set difficulty = 3 where difficulty is null and zone = 'slot';
-- Tài khoản đang có nhiều hơn 2 việc khó trong khe thì nâng max_hard cho vừa, để không khóa dữ liệu sẵn có.
update super_day.lifestyle_settings s set max_hard = least(3, greatest(2, (select count(*) from super_day.habits h where h.user_id = s.user_id and h.zone in ('slot', 'rhythm') and h.difficulty = 3)));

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
  limit_hard integer;
  in_hard integer;
  new_diff integer;
  hid uuid;
  ids uuid[];
  i integer;
  zone_name text;
  log_date date;
  log_status text;
begin
  insert into super_day.lifestyle_settings(user_id) values (u) on conflict do nothing;
  select max_slots, least(max_slots, max_hard) into limit_slots, limit_hard from super_day.lifestyle_settings where user_id = u;
  if p_kind = 'habit' then
    hid := (p_payload->>'id')::uuid;
    if hid is null then raise exception 'Thiếu mã thói quen.'; end if;
    select * into h from super_day.habits where user_id = u and id = hid;
    base := case when found then to_jsonb(h) else jsonb_build_object('name', '', 'kind', 'build', 'zone', 'queue',
      'position', coalesce((select max(position) + 1 from super_day.habits where user_id = u and zone = coalesce(patch->>'zone', 'queue')), 0),
      'cue', '', 'full_version', '', 'tiny_version', '', 'reward', '', 'why', '', 'days', '[1,2,3,4,5,6,7]'::jsonb, 'slot_started_on', null, 'part_of_day', 'day', 'difficulty', null, 'target_days', null,
      'day_order', coalesce((select max(day_order) + 1 from super_day.habits where user_id = u), 0)) end;
    for k in select jsonb_object_keys(patch) loop
      if k not in ('name', 'kind', 'zone', 'position', 'cue', 'full_version', 'tiny_version', 'reward', 'why', 'days', 'slot_started_on', 'part_of_day', 'day_order', 'difficulty', 'target_days') then raise exception 'Trường thói quen không hợp lệ.'; end if;
      if expected ? k and base->k is distinct from expected->k then raise exception 'CONFLICT: Thói quen đã thay đổi trên thiết bị khác.' using errcode = '40001'; end if;
    end loop;
    -- Entering the building slots respects the account's slot limit (SPEC P1.1).
    if patch->>'zone' = 'slot' and base->>'zone' is distinct from 'slot' then
      select count(*) into in_slot from super_day.habits where user_id = u and zone = 'slot';
      if in_slot >= limit_slots then raise exception 'Đã đủ % việc khó và vừa đang rèn.', limit_slots; end if;
    end if;
    -- Hôm nay mới (13/12/2026): việc khó đang rèn (vùng slot hoặc rhythm, độ khó 3) không vượt max_hard. Độ khó trống coi là Vừa.
    new_diff := coalesce((case when patch ? 'difficulty' then patch->>'difficulty' else base->>'difficulty' end)::integer, 2);
    if new_diff = 3 and coalesce(patch->>'zone', base->>'zone') in ('slot', 'rhythm')
       and not (base->>'zone' in ('slot', 'rhythm') and coalesce((base->>'difficulty')::integer, 2) = 3) then
      select count(*) into in_hard from super_day.habits where user_id = u and id <> hid and zone in ('slot', 'rhythm') and coalesce(difficulty, 2) = 3;
      if in_hard >= limit_hard then raise exception 'Đã đủ % việc khó đang rèn.', limit_hard; end if;
    end if;
    -- Một lần rèn mới bắt đầu khi đưa ra Hôm nay từ Chờ hoặc Nhịp sống; đổi giữa Dễ và Vừa, Khó không đếm lại.
    if patch->>'zone' in ('slot', 'rhythm') and coalesce(base->>'zone', 'queue') not in ('slot', 'rhythm') and not patch ? 'slot_started_on' then
      patch := patch || jsonb_build_object('slot_started_on', (select (now() at time zone p.timezone)::date from super_day.profiles p where p.id = u));
    end if;
    if patch ? 'zone' and base->>'zone' is distinct from patch->>'zone' and not patch ? 'position' then
      patch := patch || jsonb_build_object('position', coalesce((select max(position) + 1 from super_day.habits where user_id = u and zone = patch->>'zone'), 0));
    end if;
    base := base || patch;
    insert into super_day.habits(id, user_id, name, kind, zone, position, cue, full_version, tiny_version, reward, why, days, slot_started_on, part_of_day, day_order, difficulty, target_days)
      values (hid, u, trim(base->>'name'), base->>'kind', base->>'zone', (base->>'position')::integer, base->>'cue', base->>'full_version',
        base->>'tiny_version', base->>'reward', base->>'why',
        array(select distinct x::smallint from jsonb_array_elements_text(base->'days') x order by 1), (base->>'slot_started_on')::date,
        base->>'part_of_day', (base->>'day_order')::integer, (base->>'difficulty')::smallint, (base->>'target_days')::smallint)
      on conflict (id) do update set name = excluded.name, kind = excluded.kind, zone = excluded.zone, position = excluded.position,
        cue = excluded.cue, full_version = excluded.full_version, tiny_version = excluded.tiny_version, reward = excluded.reward,
        why = excluded.why, days = excluded.days, slot_started_on = excluded.slot_started_on,
        part_of_day = excluded.part_of_day, day_order = excluded.day_order, difficulty = excluded.difficulty, target_days = excluded.target_days, updated_at = now()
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
      if k not in ('max_slots', 'max_hard', 'wake_time') then raise exception 'Trường cài đặt Nếp sống không hợp lệ.'; end if;
    end loop;
    if patch ? 'max_slots' then
      select count(*) into in_slot from super_day.habits where user_id = u and zone = 'slot';
      if (patch->>'max_slots')::integer < in_slot then
        raise exception 'Đang rèn % việc khó và vừa. Hãy cho bớt về Chờ hoặc sang Nhịp sống trước khi giảm.', in_slot;
      end if;
    end if;
    if patch ? 'max_hard' then
      select count(*) into in_hard from super_day.habits where user_id = u and zone in ('slot', 'rhythm') and coalesce(difficulty, 2) = 3;
      if (patch->>'max_hard')::integer < in_hard then
        raise exception 'Đang rèn % việc khó. Hãy cho bớt về Chờ hoặc sang Nhịp sống trước khi giảm.', in_hard;
      end if;
    end if;
    update super_day.lifestyle_settings set
      max_slots = coalesce((patch->>'max_slots')::smallint, max_slots),
      max_hard = coalesce((patch->>'max_hard')::smallint, max_hard),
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
