create table public.workspace_lists (
  user_id uuid not null references public.profiles(id) on delete cascade,
  collection text not null check (collection in ('ideas', 'phases')),
  revision uuid not null default gen_random_uuid(),
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  primary key (user_id, collection)
);

alter table public.workspace_lists enable row level security;
create policy workspace_lists_read on public.workspace_lists for select to authenticated
  using (user_id = (select auth.uid()));
create policy workspace_lists_insert on public.workspace_lists for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy workspace_lists_update on public.workspace_lists for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.workspace_lists from public, anon, authenticated;
grant select, insert on public.workspace_lists to authenticated;
grant update (items, revision) on public.workspace_lists to authenticated;

create function public.write_workspace_list(p_owner uuid, p_collection text, p_revision uuid, p_items jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  next_revision uuid := gen_random_uuid();
begin
  if auth.uid() is null or p_owner is distinct from auth.uid() then
    raise exception 'Danh sách thuộc tài khoản khác.' using errcode = '42501';
  end if;
  if p_revision is null then
    insert into public.workspace_lists (user_id, collection, revision, items)
      values (p_owner, p_collection, next_revision, p_items) on conflict do nothing;
  else
    update public.workspace_lists set items = p_items, revision = next_revision
      where user_id = p_owner and collection = p_collection and revision = p_revision;
  end if;
  if not found then raise exception 'Danh sách vừa thay đổi trên thiết bị khác.' using errcode = '40001'; end if;
  return next_revision;
end;
$$;

revoke all on function public.write_workspace_list(uuid, text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.write_workspace_list(uuid, text, uuid, jsonb) to authenticated;
