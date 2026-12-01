create table public.daily_stories (
  id text primary key,
  title text not null check (btrim(title) <> ''),
  category text not null,
  subtitle text,
  location_or_lifespan text,
  emotion text,
  image_brief text,
  story_markdown text not null check (btrim(story_markdown) <> ''),
  afterthought text,
  verified_facts text,
  sources text[] not null check (cardinality(sources) > 0),
  source_markdown text not null,
  display_order integer not null unique check (display_order > 0),
  image_url text,
  image_source text,
  image_license text,
  image_credit text,
  image_rights_status text not null default 'pending'
    check (image_rights_status in ('pending', 'approved', 'rejected')),
  publication_status text not null default 'draft'
    check (publication_status in ('draft', 'published')),

  constraint daily_story_id_matches_category check (
    (category = 'landmark' and id ~ '^DL-[0-9]{2,}$')
    or (category = 'person' and id ~ '^DN-[0-9]{2,}$')
  ),
  constraint daily_story_approved_image_has_attribution check (
    image_rights_status <> 'approved' or (
      nullif(btrim(image_url), '') is not null
      and nullif(btrim(image_source), '') is not null
      and nullif(btrim(image_license), '') is not null
      and nullif(btrim(image_credit), '') is not null
    )
  )
);

alter table public.daily_stories enable row level security;

revoke all on public.daily_stories from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.daily_stories to service_role;
grant select (
  id, title, category, subtitle, location_or_lifespan, story_markdown,
  afterthought, sources, display_order, image_url, image_source, image_license, image_credit
) on public.daily_stories to authenticated;

create policy "Read published daily stories with approved images"
  on public.daily_stories for select to authenticated
  using (publication_status = 'published' and image_rights_status = 'approved');
