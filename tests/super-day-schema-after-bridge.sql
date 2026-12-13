-- Sau khi xóa lớp nối: public không còn gì của Super Day, super_day vẫn chạy.
do $after$
begin
  if exists (select 1 from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r','v')) then
    raise exception 'public còn bảng hoặc view sau khi xóa lớp nối';
  end if;
  if exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace) then
    raise exception 'public còn hàm sau khi xóa lớp nối';
  end if;
end
$after$;
set role authenticated;
select set_config('request.jwt.claim.sub', 'dddddddd-0000-4000-8000-000000000001', false);
select super_day.mutate(gen_random_uuid(), 'task', '{"date":"2026-12-13","slot":2,"patch":{"title":"Ghi sau khi xóa lớp nối"}}');
reset role;
