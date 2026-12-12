-- Xóa lớp nối tạm trong public sau khi chuyển Super Day sang super_day.
-- Chạy khi iPhone và Windows đã mở bản ứng dụng mới và Edge Function mới đã chạy ổn (đề xuất sau 7 ngày).
-- Chỉ xóa view và hàm có ghi chú "Lớp nối tạm tới super_day"; không đụng content_*, gp_* hay thứ khác.
do $drop$
declare r record;
begin
  set local search_path = '';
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
end
$drop$;
notify pgrst, 'reload schema';
