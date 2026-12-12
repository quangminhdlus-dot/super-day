-- Ứng dụng hiện chữ thô, nên đổi dấu gạch kiểu bản thảo (--- và --) thành dấu gạch thật.
update public.daily_stories set
  title = replace(replace(title, '---', '—'), '--', '–'),
  subtitle = replace(replace(subtitle, '---', '—'), '--', '–'),
  location_or_lifespan = replace(replace(location_or_lifespan, '---', '—'), '--', '–'),
  story_markdown = replace(replace(story_markdown, '---', '—'), '--', '–'),
  afterthought = replace(replace(afterthought, '---', '—'), '--', '–')
where concat_ws(' ', title, subtitle, location_or_lifespan, story_markdown, afterthought) like '%--%';
