alter table public.daily_stories
  add column content_verified_at timestamptz,
  add column visible_from date,
  add constraint daily_story_publication_requires_review check (
    publication_status <> 'published' or (content_verified_at is not null and visible_from is not null)
  ) not valid;

-- Carry forward the two editions verified at the original launch.
update public.daily_stories
set content_verified_at = '2026-12-01 00:00:00+07', visible_from = '2026-11-27'
where id in ('DL-06', 'DL-13') and publication_status = 'published';

alter table public.daily_stories validate constraint daily_story_publication_requires_review;

drop policy "Read published daily stories with approved images" on public.daily_stories;
create policy "Read verified published stories"
  on public.daily_stories for select to authenticated
  using (
    publication_status = 'published'
    and content_verified_at is not null
    and visible_from <= (now() at time zone 'Asia/Ho_Chi_Minh')::date
  );

grant select (visible_from, image_rights_status) on public.daily_stories to authenticated;

-- Retain the original return shape for already installed clients.
create or replace function public.daily_story_for_date(p_day date)
returns table (
  id text, title text, subtitle text, location_or_lifespan text,
  story_markdown text, afterthought text, sources text[],
  image_url text, image_source text, image_license text, image_credit text
)
language sql stable security invoker
set search_path = ''
as $$
  with candidates as (
    select s.id, s.title, s.subtitle, s.location_or_lifespan,
      s.story_markdown, s.afterthought, s.sources, s.display_order,
      case when s.image_rights_status = 'approved' then s.image_url end as image_url,
      case when s.image_rights_status = 'approved' then s.image_source end as image_source,
      case when s.image_rights_status = 'approved' then s.image_license end as image_license,
      case when s.image_rights_status = 'approved' then s.image_credit end as image_credit
    from public.daily_stories s
    where s.visible_from <= p_day
  )
  select c.id, c.title, c.subtitle, c.location_or_lifespan,
    c.story_markdown, c.afterthought, c.sources,
    c.image_url, c.image_source, c.image_license, c.image_credit
  from candidates c
  order by c.display_order
  offset (
    select mod(mod(p_day - date '2026-11-27', greatest(count(*), 1)) + greatest(count(*), 1), greatest(count(*), 1))
    from candidates
  )
  limit 1;
$$;
