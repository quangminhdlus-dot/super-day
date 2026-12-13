-- Chuyển Super Day từ ngăn public sang ngăn riêng super_day (dự án Supabase "Cá Nhân").
--
-- Phạm vi: ĐÚNG 14 bảng và 14 hàm của Super Day, ghi tên cố định bên dưới.
-- KHÔNG đụng: 15 bảng và 13 hàm content_* (Super Content), bảng và hàm gp_* cùng
-- kho ảnh gp_photos (một ứng dụng khác), hàm rls_auto_enable (của Supabase).
--
-- ALTER ... SET SCHEMA giữ nguyên dữ liệu, chỉ mục, khóa, luật bảo mật theo dòng (RLS),
-- quyền và trigger (kể cả trigger tạo hồ sơ khi đăng ký tài khoản trên auth.users).
-- Thân hàm có ghi "public.<tên Super Day>" được viết lại thành "super_day.<tên>".
--
-- Để ứng dụng đã cài trên iPhone và Edge Function bản cũ không gãy trong lúc chờ cập nhật,
-- tệp này tạo lớp nối tạm trong public: view đọc qua (security_invoker) và hàm chuyển tiếp
-- cùng tên. Lớp nối tạm được xóa bằng supabase/pending/drop_public_bridge.sql khi mọi máy
-- đã chạy bản mới. Quay lại toàn bộ: supabase/rollback/super_day_back_to_public.sql.

do $move$
declare
  v_tables constant text[] := array[
    'profiles','days','tasks','reminder_settings','mutation_receipts','notification_jobs',
    'workspace_lists','calendar_events','calendar_revisions','calendar_push_jobs',
    'daily_stories','habits','lifestyle_settings','habit_logs'];
  v_functions constant text[] := array[
    'mutate','apply_lifestyle_mutation','delete_unfinished_task','handle_new_user',
    'reject_canceled_carry','claim_due_reminders','load_calendar_events','write_calendar_events',
    'write_workspace_list','confirm_calendar_in_app_reminders','reset_calendar_in_app_reminders',
    'claim_calendar_push','retry_calendar_device','daily_story_for_date'];
  -- Hàm ứng dụng hoặc Edge Function gọi trực tiếp, cần hàm chuyển tiếp tạm trong public.
  v_bridged constant text[] := array[
    'mutate','delete_unfinished_task','claim_due_reminders','load_calendar_events','write_calendar_events',
    'write_workspace_list','confirm_calendar_in_app_reminders','claim_calendar_push','retry_calendar_device',
    'daily_story_for_date'];
  v_names text;
  v_name text;
  v_fn record;
  v_grant record;
  v_def text;
  v_new text;
  v_args text;
  v_count integer;
  v_before bigint;
  v_after bigint;
begin
  -- In tên đầy đủ (super_day.x) khi sinh định nghĩa hàm, không phụ thuộc search_path.
  set local search_path = '';
  v_names := array_to_string(v_tables || v_functions, '|');

  -- 0. Kiểm điều kiện trước khi đổi bất cứ thứ gì.
  if exists (select 1 from pg_catalog.pg_namespace where nspname = 'super_day') then
    raise exception 'Ngăn super_day đã tồn tại, dừng để không ghi đè';
  end if;
  select count(*) into v_count from pg_catalog.pg_class
   where relnamespace = 'public'::regnamespace and relkind = 'r' and relname = any(v_tables);
  if v_count <> 14 then raise exception 'Cần đủ 14 bảng Super Day trong public, thấy %', v_count; end if;
  select count(*) into v_count from pg_catalog.pg_proc
   where pronamespace = 'public'::regnamespace and proname = any(v_functions);
  if v_count <> 14 then raise exception 'Cần đúng 14 hàm Super Day trong public (không trùng tên), thấy %', v_count; end if;

  -- 1. Sao lưu trong ngăn sao_luu: bản sao dữ liệu từng bảng và định nghĩa từng hàm.
  create schema if not exists sao_luu;
  foreach v_name in array v_tables loop
    execute format('create table sao_luu.%I as table public.%I', v_name || '_truoc_doi_ngan', v_name);
  end loop;
  create table sao_luu.ham_truoc_doi_ngan as
    select p.proname::text as ten_ham, pg_catalog.pg_get_functiondef(p.oid) as dinh_nghia
      from pg_catalog.pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.proname = any(v_functions);

  -- 2. Tạo ngăn super_day, mở cho đúng ba vai trò Supabase dùng (quyền trên từng bảng, hàm giữ nguyên).
  create schema super_day;
  grant usage on schema super_day to anon, authenticated, service_role;

  -- 3. Chuyển bảng (dữ liệu, chỉ mục, khóa, RLS, quyền, trigger đi theo bảng).
  foreach v_name in array v_tables loop
    execute format('alter table public.%I set schema super_day', v_name);
  end loop;

  -- 4. Chuyển hàm, rồi viết lại thân hàm. CREATE OR REPLACE giữ nguyên quyền và trigger đang gắn.
  for v_fn in select p.oid from pg_catalog.pg_proc p
               where p.pronamespace = 'public'::regnamespace and p.proname = any(v_functions) loop
    execute format('alter function %s set schema super_day', v_fn.oid::regprocedure);
  end loop;
  for v_fn in select p.oid, p.proname from pg_catalog.pg_proc p
               where p.pronamespace = 'super_day'::regnamespace loop
    v_def := pg_catalog.pg_get_functiondef(v_fn.oid);
    v_new := pg_catalog.regexp_replace(v_def, '\mpublic\.(' || v_names || ')\M', 'super_day.\1', 'g');
    if v_new <> v_def then execute v_new; end if;
  end loop;
  if exists (select 1 from pg_catalog.pg_proc p where p.pronamespace = 'super_day'::regnamespace
              and pg_catalog.pg_get_functiondef(p.oid) ~ ('\mpublic\.(' || v_names || ')\M')) then
    raise exception 'Còn thân hàm trỏ public sau khi viết lại';
  end if;

  -- 5. Lớp nối tạm trong public cho bản ứng dụng và Edge Function cũ.
  foreach v_name in array v_tables loop
    execute format('create view public.%I with (security_invoker = true) as select * from super_day.%I', v_name, v_name);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', v_name);
    for v_grant in select grantee, privilege_type from information_schema.role_table_grants
                    where table_schema = 'super_day' and table_name = v_name
                      and grantee in ('anon','authenticated','service_role')
                      and privilege_type in ('SELECT','INSERT','UPDATE','DELETE') loop
      execute format('grant %s on public.%I to %I', v_grant.privilege_type, v_name, v_grant.grantee);
    end loop;
    execute format('comment on view public.%I is %L', v_name, 'Lớp nối tạm tới super_day, xóa bằng supabase/pending/drop_public_bridge.sql');
  end loop;

  for v_fn in select p.oid, p.proname, p.proargnames, p.proargmodes, p.pronargs from pg_catalog.pg_proc p
               where p.pronamespace = 'super_day'::regnamespace and p.proname = any(v_bridged) loop
    select string_agg(format('%1$I => %1$I', n), ', ' order by o) into v_args
      from unnest(v_fn.proargnames[1:v_fn.pronargs]) with ordinality as a(n, o);
    execute format(
      'create function public.%I(%s) returns %s language sql volatile security invoker set search_path = '''' as $bridge$ select * from super_day.%I(%s) $bridge$',
      v_fn.proname, pg_catalog.pg_get_function_arguments(v_fn.oid), pg_catalog.pg_get_function_result(v_fn.oid),
      v_fn.proname, coalesce(v_args, ''));
    execute format('revoke all on function public.%I(%s) from public, anon, authenticated, service_role',
      v_fn.proname, pg_catalog.pg_get_function_identity_arguments(v_fn.oid));
    for v_grant in select grantee from information_schema.routine_privileges
                    where routine_schema = 'super_day' and specific_name = v_fn.proname || '_' || v_fn.oid
                      and grantee in ('anon','authenticated','service_role') and privilege_type = 'EXECUTE' loop
      execute format('grant execute on function public.%I(%s) to %I',
        v_fn.proname, pg_catalog.pg_get_function_identity_arguments(v_fn.oid), v_grant.grantee);
    end loop;
    execute format('comment on function public.%I(%s) is %L', v_fn.proname,
      pg_catalog.pg_get_function_identity_arguments(v_fn.oid),
      'Lớp nối tạm tới super_day, xóa bằng supabase/pending/drop_public_bridge.sql');
  end loop;

  -- 6. Kiểm sau khi chuyển: đủ dòng, RLS còn bật, không còn bảng Super Day nào trong public.
  foreach v_name in array v_tables loop
    execute format('select count(*) from sao_luu.%I', v_name || '_truoc_doi_ngan') into v_before;
    execute format('select count(*) from super_day.%I', v_name) into v_after;
    if v_before <> v_after then raise exception 'Bảng % lệch số dòng: % so với %', v_name, v_before, v_after; end if;
  end loop;
  if exists (select 1 from pg_catalog.pg_class where relnamespace = 'super_day'::regnamespace and relkind = 'r' and not relrowsecurity) then
    raise exception 'Có bảng super_day chưa bật RLS';
  end if;
  if exists (select 1 from pg_catalog.pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname = any(v_tables)) then
    raise exception 'Còn bảng Super Day trong public';
  end if;
end
$move$;

-- Báo PostgREST đọc lại cấu trúc (hai ngăn).
notify pgrst, 'reload schema';
