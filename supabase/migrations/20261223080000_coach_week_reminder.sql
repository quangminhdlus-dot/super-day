-- Nhắc báo cáo tuần của Trợ lý (anh chốt 23/12/2026): tối Chủ nhật 20:00 giờ địa phương, mặc định TẮT.
-- Nhắc chỉ là một thông báo đẩy; chạm vào thì ứng dụng mở Trợ lý và mới phân tích (không có gì tự gọi AI).
-- 1) Sao lưu cài đặt nhắc và định nghĩa ba hàm trước khi sửa.
-- 2) Thêm loại 'coach_week' vào hai ràng buộc kind.
-- 3) claim_due_reminders chỉ tạo việc coach_week vào Chủ nhật (giờ địa phương của tài khoản).
-- 4) Tài khoản mới và tài khoản cũ đều có sẵn một dòng coach_week 20:00, enabled = false.
create schema if not exists sao_luu;
create table sao_luu.reminder_settings_truoc_coach_week as table super_day.reminder_settings;
create table sao_luu.ham_truoc_coach_week as
  select p.proname::text as ten_ham, pg_catalog.pg_get_functiondef(p.oid) as dinh_nghia
    from pg_catalog.pg_proc p where p.pronamespace = 'super_day'::regnamespace and p.proname in ('claim_due_reminders', 'handle_new_user');

alter table super_day.reminder_settings drop constraint reminder_settings_kind_check;
alter table super_day.reminder_settings add constraint reminder_settings_kind_check
  check (kind in ('morning', 'noon', 'evening', 'coach_week'));
alter table super_day.notification_jobs drop constraint notification_jobs_kind_check;
alter table super_day.notification_jobs add constraint notification_jobs_kind_check
  check (kind in ('morning', 'noon', 'evening', 'coach_week', 'test'));

create or replace function super_day.claim_due_reminders(p_now timestamptz default now())
returns setof super_day.notification_jobs language plpgsql security definer set search_path = '' as $$
begin
  insert into super_day.notification_jobs(user_id, kind, local_date, event_key, created_at)
  select p.id, r.kind, (p_now at time zone p.timezone)::date,
    r.kind || ':' || ((p_now at time zone p.timezone)::date)::text, p_now
  from super_day.profiles p join super_day.reminder_settings r on r.user_id = p.id
  where r.enabled and exists (select 1 from auth.users a where a.id = p.id and a.email_confirmed_at is not null)
    and (r.kind <> 'coach_week' or extract(dow from (p_now at time zone p.timezone)) = 0)
    and p_now >= (((p_now at time zone p.timezone)::date + r.time) at time zone p.timezone)
    and p_now < (((p_now at time zone p.timezone)::date + r.time) at time zone p.timezone) + interval '15 minutes'
  on conflict (user_id, event_key) do nothing;
  return query
  with due as (
    select j.id from super_day.notification_jobs j
    where j.kind <> 'test' and j.attempts < 5 and j.created_at > p_now - interval '20 minutes'
      and (j.status in ('pending', 'failed') or (j.status = 'processing' and j.claimed_at < p_now - interval '3 minutes'))
    order by j.created_at for update skip locked limit 100
  ) update super_day.notification_jobs j set status = 'processing', attempts = attempts + 1, claimed_at = p_now
    from due where j.id = due.id returning j.*;
end; $$;
revoke all on function super_day.claim_due_reminders(timestamptz) from public, anon, authenticated;
grant execute on function super_day.claim_due_reminders(timestamptz) to service_role;

create or replace function super_day.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into super_day.profiles(id) values (new.id);
  insert into super_day.reminder_settings(user_id, kind, time, enabled) values
    (new.id, 'morning', '06:00', true), (new.id, 'noon', '13:00', true), (new.id, 'evening', '20:30', true),
    (new.id, 'coach_week', '20:00', false);
  return new;
end; $$;
revoke all on function super_day.handle_new_user() from public, anon, authenticated;

insert into super_day.reminder_settings(user_id, kind, time, enabled)
select p.id, 'coach_week', '20:00'::time, false from super_day.profiles p on conflict do nothing;
