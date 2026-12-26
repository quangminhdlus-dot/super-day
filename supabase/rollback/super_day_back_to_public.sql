-- QUAY LẠI: đưa Super Day từ super_day về public như trước khi chuyển.
-- Chỉ dùng khi bản chuyển bị hỏng. Sau khi chạy, đẩy lại mã ứng dụng và Edge Function bản cũ
-- (bỏ db: { schema: 'super_day' }). Dữ liệu ghi trong lúc ở super_day được giữ nguyên vì bảng được chuyển, không chép.
do $back$
declare
  v_tables constant text[] := array[
    'profiles','days','tasks','reminder_settings','mutation_receipts','notification_jobs',
    'workspace_lists','calendar_events','calendar_revisions','calendar_push_jobs',
    'daily_stories','habits','lifestyle_settings','habit_logs','habit_reviews','coach_reports','notes'];
  v_functions constant text[] := array[
    'mutate','apply_lifestyle_mutation','delete_unfinished_task','handle_new_user',
    'reject_canceled_carry','claim_due_reminders','load_calendar_events','write_calendar_events',
    'write_workspace_list','confirm_calendar_in_app_reminders','reset_calendar_in_app_reminders',
    'claim_calendar_push','retry_calendar_device','daily_story_for_date','save_coach_report','mark_coach_applied','save_note'];
  v_names text := array_to_string(v_tables || v_functions, '|');
  r record;
  v_def text;
  v_new text;
begin
  set local search_path = '';
  -- 1. Bỏ lớp nối tạm nếu còn.
  for r in select c.oid::regclass as obj from pg_catalog.pg_class c
            where c.relnamespace = 'public'::regnamespace and c.relkind = 'v'
              and pg_catalog.obj_description(c.oid, 'pg_class') like 'Lớp nối tạm tới super_day%' loop
    execute format('drop view %s', r.obj);
  end loop;
  for r in select p.oid::regprocedure as obj from pg_catalog.pg_proc p
            where p.pronamespace = 'public'::regnamespace
              and pg_catalog.obj_description(p.oid, 'pg_proc') like 'Lớp nối tạm tới super_day%' loop
    execute format('drop function %s', r.obj);
  end loop;
  -- 2. Đưa bảng và hàm về public, viết lại thân hàm.
  foreach v_def in array v_tables loop
    execute format('alter table super_day.%I set schema public', v_def);
  end loop;
  for r in select p.oid from pg_catalog.pg_proc p
            where p.pronamespace = 'super_day'::regnamespace and p.proname = any(v_functions) loop
    execute format('alter function %s set schema public', r.oid::regprocedure);
  end loop;
  for r in select p.oid from pg_catalog.pg_proc p
            where p.pronamespace = 'public'::regnamespace and p.proname = any(v_functions) loop
    v_def := pg_catalog.pg_get_functiondef(r.oid);
    v_new := pg_catalog.regexp_replace(v_def, '\msuper_day\.(' || v_names || ')\M', 'public.\1', 'g');
    if v_new <> v_def then execute v_new; end if;
  end loop;
  if exists (select 1 from pg_catalog.pg_class where relnamespace = 'super_day'::regnamespace)
     or exists (select 1 from pg_catalog.pg_proc where pronamespace = 'super_day'::regnamespace) then
    raise exception 'Ngăn super_day còn đối tượng lạ, dừng để kiểm tay';
  end if;
  drop schema super_day;
end
$back$;
notify pgrst, 'reload schema';
