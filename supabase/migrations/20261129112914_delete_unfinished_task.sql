alter table public.tasks add column carry_canceled boolean not null default false;

create function public.reject_canceled_carry()
returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.tasks where user_id = new.user_id and id = new.previous_task_id and carry_canceled) then
    raise exception 'Công việc chuyển tiếp này đã được xóa.';
  end if;
  return new;
end;
$$;

revoke all on function public.reject_canceled_carry() from public, anon, authenticated;
create trigger reject_canceled_carry before insert on public.tasks for each row
  when (new.previous_task_id is not null) execute function public.reject_canceled_carry();

create function public.delete_unfinished_task(p_mutation_id uuid, p_task_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid();
  task public.tasks;
  result jsonb := '{}'::jsonb;
begin
  if u is null or not exists (select 1 from auth.users where id = u and email_confirmed_at is not null) then
    raise exception 'Cần đăng nhập bằng email đã xác minh.' using errcode = '42501';
  end if;
  if p_mutation_id is null or p_task_id is null then raise exception 'Thiếu mã thao tác hoặc công việc.'; end if;

  -- Share the lock and receipt log with mutate so carry and deletion serialize.
  perform pg_advisory_xact_lock(hashtextextended(u::text, 0));
  if exists (select 1 from public.mutation_receipts where user_id = u and mutation_id = p_mutation_id) then
    return result;
  end if;
  select * into task from public.tasks where user_id = u and id = p_task_id;
  if found then
    if task.completed or task.carry_canceled or exists (select 1 from public.tasks where user_id = u and previous_task_id = task.id) then
      raise exception 'CONFLICT: Công việc đã hoàn thành hoặc đã chuyển ngày trên thiết bị khác.' using errcode = '40001';
    end if;
    delete from public.tasks where user_id = u and id = p_task_id;
    -- Preserve the previous day's history without reactivating the canceled carry.
    update public.tasks set carry_canceled = true where user_id = u and id = task.previous_task_id;
  end if;
  insert into public.mutation_receipts (user_id, mutation_id, result) values (u, p_mutation_id, result);
  return result;
end;
$$;

revoke all on function public.delete_unfinished_task(uuid, uuid) from public, anon, authenticated;
grant execute on function public.delete_unfinished_task(uuid, uuid) to authenticated;
