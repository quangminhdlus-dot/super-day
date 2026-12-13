-- Hôm nay mới, lát 2 (anh duyệt 13/12/2026 14:00, bảo làm 14:37 VN): ba mức có điểm, đến mốc hỏi bốn câu mức tự động,
-- rà soát tối Chủ nhật, tích bù hôm qua.
-- Chỉ THÊM: cột habits.level_2 (mô tả mức 2), cột habit_logs.level (mức 1 đến 3, lần tích cũ để trống),
-- bảng mới habit_reviews; thêm loại 'habit-review' vào RPC mutate. Không sửa, không xóa dòng nào.
alter table super_day.habits add column level_2 text not null default '' check (char_length(level_2) <= 1000);
alter table super_day.habit_logs add column level smallint check (level between 1 and 3);

create table super_day.habit_reviews (
  user_id uuid not null,
  habit_id uuid not null,
  date date not null,
  -- milestone = đến mốc 30, 66, 100 ngày; weekly = rà soát tối Chủ nhật.
  kind text not null check (kind in ('milestone', 'weekly')),
  -- Bốn câu SRBAI (Gardner 2012), mỗi câu 1 (hoàn toàn không đồng ý) đến 7 (hoàn toàn đồng ý).
  answers smallint[] check (answers is null or (cardinality(answers) = 4 and 1 <= all(answers) and 7 >= all(answers))),
  -- Thói quen ở Nhịp sống chỉ hỏi "tuần này còn giữ không".
  kept boolean,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, habit_id, date, kind),
  foreign key (user_id, habit_id) references super_day.habits(user_id, id) on delete cascade,
  check (answers is not null or kept is not null)
);
alter table super_day.habit_reviews enable row level security;
create policy own_habit_reviews on super_day.habit_reviews for select to authenticated using (user_id = (select auth.uid()));
revoke all on super_day.habit_reviews from anon, authenticated;
grant select on super_day.habit_reviews to authenticated;
grant all on super_day.habit_reviews to service_role;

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
  log_level integer;
  review_kind text;
  review_answers smallint[];
begin
  insert into super_day.lifestyle_settings(user_id) values (u) on conflict do nothing;
  select max_slots, least(max_slots, max_hard) into limit_slots, limit_hard from super_day.lifestyle_settings where user_id = u;
  if p_kind = 'habit' then
    hid := (p_payload->>'id')::uuid;
    if hid is null then raise exception 'Thiếu mã thói quen.'; end if;
    select * into h from super_day.habits where user_id = u and id = hid;
    base := case when found then to_jsonb(h) else jsonb_build_object('name', '', 'kind', 'build', 'zone', 'queue',
      'position', coalesce((select max(position) + 1 from super_day.habits where user_id = u and zone = coalesce(patch->>'zone', 'queue')), 0),
      'cue', '', 'full_version', '', 'tiny_version', '', 'reward', '', 'why', '', 'days', '[1,2,3,4,5,6,7]'::jsonb, 'slot_started_on', null, 'part_of_day', 'day', 'difficulty', null, 'target_days', null, 'level_2', '',
      'day_order', coalesce((select max(day_order) + 1 from super_day.habits where user_id = u), 0)) end;
    for k in select jsonb_object_keys(patch) loop
      if k not in ('name', 'kind', 'zone', 'position', 'cue', 'full_version', 'tiny_version', 'reward', 'why', 'days', 'slot_started_on', 'part_of_day', 'day_order', 'difficulty', 'target_days', 'level_2') then raise exception 'Trường thói quen không hợp lệ.'; end if;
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
    insert into super_day.habits(id, user_id, name, kind, zone, position, cue, full_version, tiny_version, reward, why, days, slot_started_on, part_of_day, day_order, difficulty, target_days, level_2)
      values (hid, u, trim(base->>'name'), base->>'kind', base->>'zone', (base->>'position')::integer, base->>'cue', base->>'full_version',
        base->>'tiny_version', base->>'reward', base->>'why',
        array(select distinct x::smallint from jsonb_array_elements_text(base->'days') x order by 1), (base->>'slot_started_on')::date,
        base->>'part_of_day', (base->>'day_order')::integer, (base->>'difficulty')::smallint, (base->>'target_days')::smallint, coalesce(base->>'level_2', ''))
      on conflict (id) do update set name = excluded.name, kind = excluded.kind, zone = excluded.zone, position = excluded.position,
        cue = excluded.cue, full_version = excluded.full_version, tiny_version = excluded.tiny_version, reward = excluded.reward,
        why = excluded.why, days = excluded.days, slot_started_on = excluded.slot_started_on,
        part_of_day = excluded.part_of_day, day_order = excluded.day_order, difficulty = excluded.difficulty, target_days = excluded.target_days, level_2 = excluded.level_2, updated_at = now()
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
      -- Lát 2: mức 1, 2, 3 cho thói quen xây (mức 1 lưu status tiny, mức 2 và 3 lưu status full). Lần tích cũ để trống mức.
      log_level := nullif(p_payload->>'level', '')::integer;
      if log_level is not null and (log_level not between 1 and 3 or log_status not in ('full', 'tiny') or (log_level = 1) <> (log_status = 'tiny')) then
        raise exception 'Mức tích không hợp lệ.';
      end if;
      insert into super_day.habit_logs(user_id, habit_id, date, status, level) values (u, hid, log_date, log_status, log_level)
        on conflict (user_id, habit_id, date) do update set status = excluded.status, level = excluded.level, updated_at = now()
        returning to_jsonb(habit_logs.*) - 'user_id' into result;
    end if;
  elsif p_kind = 'habit-review' then
    -- Lát 2: bốn câu mức tự động (SRBAI, 1 đến 7) khi đến mốc hoặc rà soát tối Chủ nhật; Nhịp sống chỉ hỏi "tuần này còn giữ không".
    hid := (p_payload->>'habit_id')::uuid;
    if not exists (select 1 from super_day.habits where user_id = u and id = hid) then raise exception 'Không tìm thấy thói quen của bạn.'; end if;
    log_date := (p_payload->>'date')::date;
    if log_date is null then raise exception 'Thiếu ngày rà soát.'; end if;
    if log_date > (select (now() at time zone p.timezone)::date from super_day.profiles p where p.id = u) then raise exception 'Chưa rà soát được cho ngày sau hôm nay.'; end if;
    review_kind := p_payload->>'kind';
    if review_kind not in ('milestone', 'weekly') then raise exception 'Loại rà soát không hợp lệ.'; end if;
    if jsonb_typeof(p_payload->'answers') = 'array' then
      select array_agg(x::smallint order by o) into review_answers from jsonb_array_elements_text(p_payload->'answers') with ordinality a(x, o);
    end if;
    if review_answers is null and jsonb_typeof(p_payload->'kept') is distinct from 'boolean' then raise exception 'Rà soát cần bốn câu trả lời hoặc câu còn giữ không.'; end if;
    insert into super_day.habit_reviews(user_id, habit_id, date, kind, answers, kept)
      values (u, hid, log_date, review_kind, review_answers, (p_payload->>'kept')::boolean)
      on conflict (user_id, habit_id, date, kind) do update set answers = excluded.answers, kept = excluded.kept, updated_at = now()
      returning to_jsonb(habit_reviews.*) - 'user_id' into result;
  end if;
  return result;
end; $$;
revoke all on function super_day.apply_lifestyle_mutation(uuid, text, jsonb) from public, anon, authenticated;

-- RPC mutate: chỉ thêm 'habit-review' vào danh sách loại chuyển sang apply_lifestyle_mutation, phần còn lại giữ nguyên từng chữ.
do $$
declare v text;
begin
  v := pg_catalog.pg_get_functiondef('super_day.mutate(uuid,text,jsonb)'::regprocedure);
  if position('''lifestyle'', ''habit-log'')' in v) = 0 then raise exception 'Không thấy danh sách loại thói quen trong mutate, dừng để không ghi sai.'; end if;
  execute replace(v, '''lifestyle'', ''habit-log'')', '''lifestyle'', ''habit-log'', ''habit-review'')');
end $$;
notify pgrst, 'reload schema';
