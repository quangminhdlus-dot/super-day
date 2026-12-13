-- Hôm nay mới, lát A (anh duyệt 14/12/2026 5:51 VN): thói quen chấm điểm 1 đến 10, dưới 5 bắt buộc ghi lý do,
-- trang Danh sách thói quen, tổng kết tuần theo điểm, ngày thành nếp.
-- Chỉ THÊM cột: habit_logs.score (1 đến 10), habit_logs.reason_tags, habit_logs.note, habits.graduated_on.
-- Lần tích cũ được quy đổi điểm theo dòng nghĩa trên màn hình (1 là không làm, 5 là làm bản nhỏ, 10 là trọn vẹn):
-- Mức 1 hoặc Nhỏ thành 5, Mức 2 thành 7, Mức 3 hoặc Đủ hoặc Giữ thành 10, Lỡ hoặc Chưa thành 1. Cột level giữ nguyên, không xóa.
-- Bắt buộc lý do dưới 5 chỉ kiểm ở lần ghi mới (trong hàm), vì lần tích cũ chưa có ô lý do.
alter table super_day.habit_logs add column score smallint check (score between 1 and 10);
alter table super_day.habit_logs add column reason_tags text[] not null default '{}' check (cardinality(reason_tags) <= 8);
alter table super_day.habit_logs add column note text not null default '' check (char_length(note) <= 500);
alter table super_day.habits add column graduated_on date;
update super_day.habit_logs set score = case
  when level = 1 then 5 when level = 2 then 7 when level = 3 then 10
  when status = 'tiny' then 5 when status in ('full', 'kept') then 10 when status in ('missed', 'lapsed') then 1 end
  where score is null;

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
  log_score integer;
  log_tags text[];
  log_note text;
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
      'cue', '', 'full_version', '', 'tiny_version', '', 'reward', '', 'why', '', 'days', '[1,2,3,4,5,6,7]'::jsonb, 'slot_started_on', null, 'part_of_day', 'day', 'difficulty', null, 'target_days', null, 'level_2', '', 'graduated_on', null,
      'day_order', coalesce((select max(day_order) + 1 from super_day.habits where user_id = u), 0)) end;
    for k in select jsonb_object_keys(patch) loop
      if k not in ('name', 'kind', 'zone', 'position', 'cue', 'full_version', 'tiny_version', 'reward', 'why', 'days', 'slot_started_on', 'part_of_day', 'day_order', 'difficulty', 'target_days', 'level_2', 'graduated_on') then raise exception 'Trường thói quen không hợp lệ.'; end if;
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
    insert into super_day.habits(id, user_id, name, kind, zone, position, cue, full_version, tiny_version, reward, why, days, slot_started_on, part_of_day, day_order, difficulty, target_days, level_2, graduated_on)
      values (hid, u, trim(base->>'name'), base->>'kind', base->>'zone', (base->>'position')::integer, base->>'cue', base->>'full_version',
        base->>'tiny_version', base->>'reward', base->>'why',
        array(select distinct x::smallint from jsonb_array_elements_text(base->'days') x order by 1), (base->>'slot_started_on')::date,
        base->>'part_of_day', (base->>'day_order')::integer, (base->>'difficulty')::smallint, (base->>'target_days')::smallint, coalesce(base->>'level_2', ''), (base->>'graduated_on')::date)
      on conflict (id) do update set name = excluded.name, kind = excluded.kind, zone = excluded.zone, position = excluded.position,
        cue = excluded.cue, full_version = excluded.full_version, tiny_version = excluded.tiny_version, reward = excluded.reward,
        why = excluded.why, days = excluded.days, slot_started_on = excluded.slot_started_on,
        part_of_day = excluded.part_of_day, day_order = excluded.day_order, difficulty = excluded.difficulty, target_days = excluded.target_days, level_2 = excluded.level_2, graduated_on = excluded.graduated_on, updated_at = now()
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
    -- Lát A (14/12/2026): điểm 1 đến 10. Có điểm thì máy chủ tự suy ra trạng thái để tỉ lệ tuần cũ vẫn đúng:
    -- thói quen xây dưới 5 là missed, 5 và 6 là tiny, từ 7 là full; thói quen bỏ dưới 5 là lapsed, từ 5 là kept.
    -- Điểm dưới 5 bắt buộc có ít nhất một lý do hoặc một dòng ghi chú (anh chốt 14/12/2026 5:36).
    if p_payload ? 'score' and jsonb_typeof(p_payload->'score') <> 'null' then
      log_score := (p_payload->>'score')::integer;
      if log_score not between 1 and 10 then raise exception 'Điểm phải từ 1 đến 10.'; end if;
      if jsonb_typeof(p_payload->'reason_tags') = 'array' then
        select coalesce(array_agg(trim(x) order by o), '{}') into log_tags from jsonb_array_elements_text(p_payload->'reason_tags') with ordinality a(x, o) where trim(x) <> '';
      else log_tags := '{}'; end if;
      if cardinality(log_tags) > 8 or exists (select 1 from unnest(log_tags) t where char_length(t) > 40) then raise exception 'Lý do không hợp lệ.'; end if;
      log_note := trim(coalesce(p_payload->>'note', ''));
      if char_length(log_note) > 500 then raise exception 'Ghi chú dài quá 500 ký tự.'; end if;
      if log_score < 5 and cardinality(log_tags) = 0 and log_note = '' then raise exception 'Điểm dưới 5 cần ghi lý do.'; end if;
      log_status := case when h.kind = 'break' then (case when log_score >= 5 then 'kept' else 'lapsed' end)
        else (case when log_score >= 7 then 'full' when log_score >= 5 then 'tiny' else 'missed' end) end;
      insert into super_day.habit_logs(user_id, habit_id, date, status, level, score, reason_tags, note) values (u, hid, log_date, log_status, null, log_score, log_tags, log_note)
        on conflict (user_id, habit_id, date) do update set status = excluded.status, level = null, score = excluded.score, reason_tags = excluded.reason_tags, note = excluded.note, updated_at = now()
        returning to_jsonb(habit_logs.*) - 'user_id' into result;
      return result;
    end if;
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
        on conflict (user_id, habit_id, date) do update set status = excluded.status, level = excluded.level, score = null, reason_tags = '{}', note = '', updated_at = now()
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
notify pgrst, 'reload schema';
