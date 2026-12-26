-- Kiểm việc chuyển Super Day sang ngăn super_day. Chạy sau migration và tests/database.sql.
do $check$
declare v_count integer;
begin
  -- Đủ 17 bảng (thêm habit_reviews ở lát 2, coach_reports ở Trợ lý AI, notes ở Ghi chú), 17 hàm trong super_day; RLS bật; bảng không còn trong public.
  select count(*) into v_count from pg_class where relnamespace = 'super_day'::regnamespace and relkind = 'r';
  if v_count <> 17 then raise exception 'super_day cần 17 bảng, thấy %', v_count; end if;
  select count(*) into v_count from pg_proc where pronamespace = 'super_day'::regnamespace;
  if v_count <> 17 then raise exception 'super_day cần 17 hàm, thấy %', v_count; end if;
  if exists (select 1 from pg_class where relnamespace = 'super_day'::regnamespace and relkind = 'r' and not relrowsecurity) then
    raise exception 'Có bảng chưa bật RLS';
  end if;
  if exists (select 1 from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r') then
    raise exception 'Còn bảng trong public';
  end if;
  -- Không thân hàm nào trỏ public, mọi hàm giữ search_path rỗng.
  if exists (select 1 from pg_proc where pronamespace = 'super_day'::regnamespace and pg_get_functiondef(oid) ~ '\mpublic\.') then
    raise exception 'Thân hàm còn trỏ public';
  end if;
  if exists (select 1 from pg_proc where pronamespace = 'super_day'::regnamespace
              and not coalesce(proconfig, '{}') @> array['search_path=""']) then
    raise exception 'Hàm mất cấu hình search_path rỗng';
  end if;
  -- Trigger đăng ký tài khoản trỏ về super_day.handle_new_user.
  if not exists (select 1 from pg_trigger t join pg_proc p on p.oid = t.tgfoid
                  where t.tgrelid = 'auth.users'::regclass and p.pronamespace = 'super_day'::regnamespace and p.proname = 'handle_new_user') then
    raise exception 'Trigger đăng ký không trỏ super_day.handle_new_user';
  end if;
  -- Quyền giữ nguyên: anon không gọi được mutate, authenticated gọi được, service_role gọi claim_due_reminders.
  if has_function_privilege('anon', 'super_day.mutate(uuid,text,jsonb)', 'execute') then raise exception 'anon gọi được mutate'; end if;
  if not has_function_privilege('authenticated', 'super_day.mutate(uuid,text,jsonb)', 'execute') then raise exception 'authenticated mất quyền mutate'; end if;
  if not has_function_privilege('service_role', 'super_day.claim_due_reminders(timestamptz)', 'execute') then raise exception 'service_role mất quyền claim_due_reminders'; end if;
  if has_function_privilege('authenticated', 'super_day.apply_lifestyle_mutation(uuid,text,jsonb)', 'execute') then raise exception 'Hàm nội bộ bị mở'; end if;
  if has_table_privilege('authenticated', 'super_day.tasks', 'insert') then raise exception 'authenticated ghi thẳng được tasks'; end if;
  if has_table_privilege('anon', 'super_day.tasks', 'select') then raise exception 'anon đọc được tasks'; end if;
  -- Lớp nối tạm: hàm public chuyển tiếp giữ đúng quyền.
  if has_function_privilege('anon', 'public.mutate(uuid,text,jsonb)', 'execute') then raise exception 'anon gọi được public.mutate'; end if;
  if not has_function_privilege('authenticated', 'public.mutate(uuid,text,jsonb)', 'execute') then raise exception 'Lớp nối thiếu quyền mutate'; end if;
  if exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname in ('apply_lifestyle_mutation','handle_new_user','reject_canceled_carry','reset_calendar_in_app_reminders')) then
    raise exception 'Hàm nội bộ hoặc trigger bị đưa ra lớp nối';
  end if;
end
$check$;

-- Bản ứng dụng cũ đi qua lớp nối: đăng ký tài khoản mới, ghi qua public.mutate, đọc qua view, RLS tách tài khoản.
insert into auth.users(id, email_confirmed_at) values ('dddddddd-0000-4000-8000-000000000001', now());
do $bridge$
declare v_tasks integer; v_profile integer;
begin
  select count(*) into v_profile from super_day.profiles where id = 'dddddddd-0000-4000-8000-000000000001';
  if v_profile <> 1 then raise exception 'Đăng ký mới không tạo hồ sơ trong super_day'; end if;
end
$bridge$;
set role authenticated;
select set_config('request.jwt.claim.sub', 'dddddddd-0000-4000-8000-000000000001', false);
select public.mutate(gen_random_uuid(), 'task', '{"date":"2026-12-13","slot":1,"patch":{"title":"Ghi qua lớp nối"}}');
do $bridge_read$
declare v_own integer; v_all integer;
begin
  select count(*) into v_own from public.tasks where title = 'Ghi qua lớp nối';
  if v_own <> 1 then raise exception 'Đọc qua view public.tasks không thấy việc vừa ghi'; end if;
  select count(*) into v_all from public.tasks where user_id <> 'dddddddd-0000-4000-8000-000000000001';
  if v_all <> 0 then raise exception 'View public.tasks lộ dữ liệu tài khoản khác'; end if;
  select count(*) into v_own from super_day.tasks where title = 'Ghi qua lớp nối';
  if v_own <> 1 then raise exception 'Việc ghi qua lớp nối không nằm trong super_day.tasks'; end if;
end
$bridge_read$;
select count(*) from public.daily_story_for_date('2026-12-13');
reset role;
select set_config('request.jwt.claim.sub', '', false);

-- Edge Function bản cũ (service_role) vẫn nhận và cập nhật việc nhắc qua lớp nối.
set role service_role;
select count(*) from public.claim_due_reminders(now());
update public.notification_jobs set error = error where false;
select public.retry_calendar_device('dddddddd-0000-4000-8000-000000000001');
reset role;
