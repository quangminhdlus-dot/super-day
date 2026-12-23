-- Không giới hạn thói quen đang rèn, và Trợ lý AI (anh chốt 23/12/2026).
-- 1) Sao lưu bản cũ vào ngăn sao_luu: cài đặt và định nghĩa hàm apply_lifestyle_mutation trước khi sửa.
-- 2) Bỏ chặn "tối đa N việc khó và vừa" và "tối đa N việc khó" trong apply_lifestyle_mutation. Hai cột max_slots, max_hard
--    giữ nguyên để không mất dữ liệu nhưng không còn ý nghĩa với ứng dụng.
-- 3) Bảng coach_reports lưu báo cáo của Trợ lý AI (chỉ đọc cho chính chủ), hai hàm save_coach_report và mark_coach_applied.
--    Trợ lý chỉ ĐỀ XUẤT; mọi thay đổi vào thói quen vẫn đi qua RPC mutate khi anh bấm Áp dụng.
create schema if not exists sao_luu;
create table sao_luu.lifestyle_settings_truoc_khong_gioi_han as table super_day.lifestyle_settings;
create table sao_luu.ham_truoc_khong_gioi_han as
  select p.proname::text as ten_ham, pg_catalog.pg_get_functiondef(p.oid) as dinh_nghia
    from pg_catalog.pg_proc p where p.pronamespace = 'super_day'::regnamespace and p.proname = 'apply_lifestyle_mutation';

create or replace function super_day.apply_lifestyle_mutation(u uuid, p_kind text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  result jsonb;
  h super_day.habits;
  base jsonb;
  patch jsonb := coalesce(p_payload->'patch', '{}'::jsonb);
  expected jsonb := coalesce(p_payload->'expected', '{}'::jsonb);
  k text;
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
    -- Không còn giới hạn số thói quen đang rèn (anh chốt 23/12/2026): khe, việc khó và việc vừa không bị chặn ở máy chủ.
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

create table super_day.coach_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references super_day.profiles(id) on delete cascade,
  -- 'all' là phân tích toàn bộ lối sống; còn lại là mã một thói quen.
  scope text not null default 'all' check (scope = 'all' or scope ~ '^[0-9a-f-]{36}$'),
  mode text not null default 'review' check (mode in ('review', 'ask')),
  question text not null default '' check (char_length(question) <= 500),
  generated_on date not null,
  model text not null default '' check (char_length(model) <= 80),
  report jsonb not null check (jsonb_typeof(report) = 'object' and pg_column_size(report) <= 60000),
  -- Vị trí các đề xuất anh đã bấm Áp dụng.
  applied smallint[] not null default '{}',
  created_at timestamptz not null default now()
);
create index coach_reports_user_created on super_day.coach_reports(user_id, created_at desc);
alter table super_day.coach_reports enable row level security;
create policy own_coach_reports on super_day.coach_reports for select to authenticated using (user_id = (select auth.uid()));
revoke all on super_day.coach_reports from anon, authenticated;
grant select on super_day.coach_reports to authenticated;
grant all on super_day.coach_reports to service_role;

create or replace function super_day.save_coach_report(p_scope text, p_mode text, p_question text, p_model text, p_report jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid();
  today date;
  row_ super_day.coach_reports;
begin
  if u is null or not exists (select 1 from auth.users where id = u and email_confirmed_at is not null) then
    raise exception 'Cần đăng nhập bằng email đã xác minh.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text, 1));
  select (now() at time zone p.timezone)::date into today from super_day.profiles p where p.id = u;
  if today is null then raise exception 'Chưa có hồ sơ.'; end if;
  -- Giữ tối đa 12 báo cáo mỗi ngày để chi phí AI không tăng ngoài ý muốn.
  if (select count(*) from super_day.coach_reports where user_id = u and generated_on = today) >= 12 then
    raise exception 'Hôm nay Trợ lý đã phân tích 12 lần. Mai hỏi tiếp nhé.';
  end if;
  insert into super_day.coach_reports(user_id, scope, mode, question, generated_on, model, report)
    values (u, coalesce(nullif(p_scope, ''), 'all'), coalesce(nullif(p_mode, ''), 'review'), left(coalesce(p_question, ''), 500), today, left(coalesce(p_model, ''), 80), p_report)
    returning * into row_;
  -- Chỉ giữ 40 báo cáo gần nhất.
  delete from super_day.coach_reports where user_id = u and id in (select id from super_day.coach_reports where user_id = u order by created_at desc offset 40);
  return to_jsonb(row_);
end; $$;

create or replace function super_day.mark_coach_applied(p_id uuid, p_index integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid();
  row_ super_day.coach_reports;
begin
  if u is null or not exists (select 1 from auth.users where id = u and email_confirmed_at is not null) then
    raise exception 'Cần đăng nhập bằng email đã xác minh.' using errcode = '42501';
  end if;
  if p_index is null or p_index not between 0 and 20 then raise exception 'Vị trí đề xuất không hợp lệ.'; end if;
  update super_day.coach_reports set applied = case when p_index = any(applied) then applied else applied || p_index::smallint end
    where id = p_id and user_id = u returning * into row_;
  if not found then raise exception 'Không tìm thấy báo cáo của bạn.'; end if;
  return to_jsonb(row_);
end; $$;
revoke all on function super_day.save_coach_report(text, text, text, text, jsonb) from public, anon;
revoke all on function super_day.mark_coach_applied(uuid, integer) from public, anon;
grant execute on function super_day.save_coach_report(text, text, text, text, jsonb) to authenticated;
grant execute on function super_day.mark_coach_applied(uuid, integer) to authenticated;
notify pgrst, 'reload schema';
