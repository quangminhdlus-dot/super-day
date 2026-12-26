-- Ghi chú: câu nói và bài học mỗi ngày (anh giao 26/12/2026).
-- 1) Sao lưu danh sách Ý tưởng và Giai đoạn trước khi giao diện gộp hai mục thành Kế hoạch. Migration này không sửa dữ liệu cũ.
-- 2) Bảng super_day.notes chỉ đọc cho chính chủ, ghi qua save_note. Hàm mutate giữ nguyên.
--    save_note dùng chung khóa và sổ mutation_receipts với mutate, nên một thao tác gửi lại không tạo bản thứ hai.
-- 3) Xóa là xóa mềm (deleted), để nút Hoàn tác luôn lấy lại được.
create schema if not exists sao_luu;
create table sao_luu.workspace_lists_truoc_ghi_chu as table super_day.workspace_lists;

create table super_day.notes (
  id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  body text not null check (length(btrim(body)) between 1 and 20000),
  label text not null default '' check (label in ('', 'quote', 'lesson')),
  starred boolean not null default false,
  read_on date,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
alter table super_day.notes enable row level security;
create policy notes_own_select on super_day.notes for select to authenticated using ((select auth.uid()) = user_id);
revoke all on super_day.notes from public, anon, authenticated;
grant select on super_day.notes to authenticated;
grant all on super_day.notes to service_role;

create function super_day.save_note(p_mutation_id uuid, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid();
  nid uuid := (p_payload->>'id')::uuid;
  patch jsonb := coalesce(p_payload->'patch', '{}'::jsonb);
  expected jsonb := coalesce(p_payload->'expected', '{}'::jsonb);
  n super_day.notes;
  k text;
  result jsonb;
begin
  if u is null or not exists (select 1 from auth.users where id = u and email_confirmed_at is not null) then
    raise exception 'Cần đăng nhập bằng email đã xác minh.' using errcode = '42501';
  end if;
  if p_mutation_id is null or nid is null then raise exception 'Thiếu mã thao tác hoặc ghi chú.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text, 0));
  select r.result into result from super_day.mutation_receipts r where r.user_id = u and r.mutation_id = p_mutation_id;
  if found then return result; end if;
  for k in select jsonb_object_keys(patch) loop
    if k not in ('body', 'label', 'starred', 'read_on', 'deleted', 'date', 'created_at') then raise exception 'Trường ghi chú không hợp lệ.'; end if;
  end loop;
  select * into n from super_day.notes where user_id = u and id = nid;
  if not found then
    insert into super_day.notes (id, user_id, date, body, label, starred, read_on, deleted, created_at)
      values (nid, u, (patch->>'date')::date, btrim(patch->>'body'), coalesce(patch->>'label', ''),
        coalesce((patch->>'starred')::boolean, false), (patch->>'read_on')::date, coalesce((patch->>'deleted')::boolean, false),
        -- Ghi lúc mất mạng thì giữ giờ ghi thật, nhưng không nhận giờ ở tương lai.
        least(coalesce((patch->>'created_at')::timestamptz, now()), now()))
      returning * into n;
  else
    if patch ? 'body' and expected ? 'body' and n.body is distinct from expected->>'body' then
      raise exception 'CONFLICT: Ghi chú đã thay đổi trên thiết bị khác.' using errcode = '40001';
    end if;
    update super_day.notes set
      body = case when patch ? 'body' then btrim(patch->>'body') else n.body end,
      label = case when patch ? 'label' then patch->>'label' else n.label end,
      starred = case when patch ? 'starred' then (patch->>'starred')::boolean else n.starred end,
      read_on = case when patch ? 'read_on' then (patch->>'read_on')::date else n.read_on end,
      deleted = case when patch ? 'deleted' then (patch->>'deleted')::boolean else n.deleted end,
      updated_at = now()
      where user_id = u and id = nid returning * into n;
  end if;
  result := to_jsonb(n);
  insert into super_day.mutation_receipts (user_id, mutation_id, result) values (u, p_mutation_id, result);
  return result;
end;
$$;
revoke all on function super_day.save_note(uuid, jsonb) from public, anon, authenticated;
grant execute on function super_day.save_note(uuid, jsonb) to authenticated;
notify pgrst, 'reload schema';
