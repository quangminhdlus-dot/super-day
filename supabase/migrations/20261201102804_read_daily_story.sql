create function public.daily_story_for_date(p_day date)
returns table (
  id text, title text, subtitle text, location_or_lifespan text,
  story_markdown text, afterthought text, sources text[],
  image_url text, image_source text, image_license text, image_credit text
)
language sql stable security invoker
set search_path = ''
as $$
  select s.id, s.title, s.subtitle, s.location_or_lifespan,
    s.story_markdown, s.afterthought, s.sources,
    s.image_url, s.image_source, s.image_license, s.image_credit
  from public.daily_stories s
  where p_day is not null
  order by s.display_order
  offset (
    select mod(mod(p_day - date '2026-11-27', tally) + tally, tally)
    from (select greatest(count(ready.id), 1) as tally from public.daily_stories ready) count_visible
  )
  limit 1;
$$;

revoke execute on function public.daily_story_for_date(date) from public, anon;
grant execute on function public.daily_story_for_date(date) to authenticated;
